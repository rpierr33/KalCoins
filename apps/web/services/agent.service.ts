import prisma from '../lib/db';
import { Decimal, toDecimal, isPositive, ZERO } from '../lib/decimal';
import { TradeService } from './trade.service';
import logger from '../lib/logger';

// ───────────────────────────────────────────────────────────
// Date helpers
// ───────────────────────────────────────────────────────────

function startOfDay(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function startOfMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

// ───────────────────────────────────────────────────────────
// Types
// ───────────────────────────────────────────────────────────

export interface CreateBeneficiaryInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  countryCode: string;
  currencyCode: string;
  notes?: string;
}

export interface UpdateBeneficiaryInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  countryCode?: string;
  currencyCode?: string;
  notes?: string;
  isActive?: boolean;
}

export interface LimitCheckResult {
  allowed: boolean;
  reason?: string;
}

export class AgentService {
  // ───────────────────────────────────────────────────────────
  // Profile
  // ───────────────────────────────────────────────────────────

  /**
   * Get agent profile with user info.
   */
  static async getProfile(userId: string) {
    const profile = await prisma.agentProfile.findUnique({
      where: { userId },
      include: { user: { select: { id: true, displayName: true, email: true, username: true, status: true, countryCode: true } } },
    });

    if (!profile) throw new Error('Agent profile not found');

    return profile;
  }

  // ───────────────────────────────────────────────────────────
  // Dashboard
  // ───────────────────────────────────────────────────────────

  /**
   * Get agent dashboard data: profile, wallet, beneficiary count,
   * today/month trade volumes, and pending cashout count.
   */
  static async getDashboard(userId: string) {
    const todayStart = startOfDay();
    const monthStart = startOfMonth();

    const [profile, wallet, beneficiaryCount, todayTrades, monthTrades, pendingCashouts] = await Promise.all([
      prisma.agentProfile.findUnique({ where: { userId } }),
      prisma.wallet.findUnique({ where: { userId } }),
      prisma.beneficiary.count({ where: { agentId: userId, isActive: true } }),
      prisma.trade.findMany({
        where: { senderId: userId, createdAt: { gte: todayStart } },
        select: { tokenAmount: true },
      }),
      prisma.trade.findMany({
        where: { senderId: userId, createdAt: { gte: monthStart } },
        select: { tokenAmount: true },
      }),
      prisma.cashoutRequest.count({ where: { userId, status: 'PENDING' } }),
    ]);

    if (!profile) throw new Error('Agent profile not found');

    const todayVolume = todayTrades.reduce(
      (sum, t) => sum.plus(toDecimal(t.tokenAmount)),
      ZERO,
    );

    const monthVolume = monthTrades.reduce(
      (sum, t) => sum.plus(toDecimal(t.tokenAmount)),
      ZERO,
    );

    return {
      profile,
      wallet,
      beneficiaryCount,
      todayVolume: todayVolume.toString(),
      monthVolume: monthVolume.toString(),
      pendingCashouts,
      dailyLimitRemaining: toDecimal(profile.dailyTransactionLimit).minus(todayVolume).toString(),
      monthlyLimitRemaining: toDecimal(profile.monthlyTransactionLimit).minus(monthVolume).toString(),
    };
  }

  // ───────────────────────────────────────────────────────────
  // Beneficiary CRUD
  // ───────────────────────────────────────────────────────────

  /**
   * Create a new beneficiary for the agent.
   */
  static async createBeneficiary(agentId: string, data: CreateBeneficiaryInput) {
    // Verify the user is actually an agent
    await AgentService.verifyAgentRole(agentId);

    const beneficiary = await prisma.beneficiary.create({
      data: {
        agentId,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email ?? null,
        phone: data.phone ?? null,
        countryCode: data.countryCode.toUpperCase(),
        currencyCode: data.currencyCode.toUpperCase(),
        notes: data.notes ?? null,
      },
    });

    logger.info(
      { agentId, beneficiaryId: beneficiary.id },
      'Beneficiary created',
    );

    return beneficiary;
  }

  /**
   * Update an existing beneficiary. Agent must own the beneficiary.
   */
  static async updateBeneficiary(agentId: string, beneficiaryId: string, data: UpdateBeneficiaryInput) {
    const beneficiary = await AgentService.getOwnedBeneficiary(agentId, beneficiaryId);

    const updated = await prisma.beneficiary.update({
      where: { id: beneficiaryId },
      data: {
        ...(data.firstName !== undefined && { firstName: data.firstName }),
        ...(data.lastName !== undefined && { lastName: data.lastName }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.countryCode !== undefined && { countryCode: data.countryCode.toUpperCase() }),
        ...(data.currencyCode !== undefined && { currencyCode: data.currencyCode.toUpperCase() }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
    });

    logger.info(
      { agentId, beneficiaryId },
      'Beneficiary updated',
    );

    return updated;
  }

  /**
   * Soft-delete a beneficiary by marking it inactive.
   * Agent must own the beneficiary.
   */
  static async deleteBeneficiary(agentId: string, beneficiaryId: string) {
    await AgentService.getOwnedBeneficiary(agentId, beneficiaryId);

    const updated = await prisma.beneficiary.update({
      where: { id: beneficiaryId },
      data: { isActive: false },
    });

    logger.info(
      { agentId, beneficiaryId },
      'Beneficiary deactivated',
    );

    return updated;
  }

  /**
   * List beneficiaries for an agent, paginated.
   */
  static async listBeneficiaries(agentId: string, page: number = 1, limit: number = 20) {
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;

    const where = { agentId, isActive: true };

    const [beneficiaries, total] = await Promise.all([
      prisma.beneficiary.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.beneficiary.count({ where }),
    ]);

    return { beneficiaries, total, page, limit: take };
  }

  /**
   * Get a single beneficiary by ID. Agent must own the beneficiary.
   */
  static async getBeneficiary(agentId: string, beneficiaryId: string) {
    return AgentService.getOwnedBeneficiary(agentId, beneficiaryId);
  }

  // ───────────────────────────────────────────────────────────
  // Trade on behalf of beneficiary
  // ───────────────────────────────────────────────────────────

  /**
   * Execute a trade on behalf of a beneficiary.
   *
   * Flow:
   * 1. Verify agent owns the beneficiary.
   * 2. Verify agent is verified.
   * 3. Check daily/monthly transaction limits.
   * 4. Resolve recipient by username.
   * 5. Execute trade via TradeService with beneficiaryId attached.
   */
  static async tradeForBeneficiary(params: {
    agentId: string;
    beneficiaryId: string;
    recipientUsername: string;
    amount: Decimal;
    note?: string;
  }) {
    const { agentId, beneficiaryId, recipientUsername, amount, note } = params;

    if (!isPositive(amount)) {
      throw new Error('Trade amount must be positive');
    }

    // 1. Verify agent owns beneficiary
    const beneficiary = await AgentService.getOwnedBeneficiary(agentId, beneficiaryId);

    if (!beneficiary.isActive) {
      throw new Error('Beneficiary is inactive');
    }

    // 2. Verify agent is verified
    const profile = await prisma.agentProfile.findUnique({ where: { userId: agentId } });
    if (!profile) throw new Error('Agent profile not found');
    if (!profile.isVerified) throw new Error('Agent account is not yet verified');

    // 3. Check limits
    const limitCheck = await AgentService.checkLimits(agentId, amount);
    if (!limitCheck.allowed) {
      throw new Error(limitCheck.reason ?? 'Transaction limit exceeded');
    }

    // 4. Resolve recipient
    const recipient = await prisma.user.findUnique({
      where: { username: recipientUsername },
      select: { id: true },
    });

    if (!recipient) {
      throw new Error(`Recipient with username "${recipientUsername}" not found`);
    }

    // 5. Execute trade
    const tradeNote = note
      ? `[On behalf of ${beneficiary.firstName} ${beneficiary.lastName}] ${note}`
      : `On behalf of ${beneficiary.firstName} ${beneficiary.lastName}`;

    const result = await TradeService.executeTrade({
      senderId: agentId,
      recipientId: recipient.id,
      amount,
      note: tradeNote,
      beneficiaryId,
    });

    // Update agent profile stats
    await prisma.agentProfile.update({
      where: { userId: agentId },
      data: {
        totalTransactions: { increment: 1 },
        totalVolume: { increment: amount as any },
      },
    });

    logger.info(
      {
        agentId,
        beneficiaryId,
        recipientUsername,
        tradeId: result.id,
        amount: amount.toString(),
      },
      'Agent trade for beneficiary completed',
    );

    return result;
  }

  // ───────────────────────────────────────────────────────────
  // Limit checks
  // ───────────────────────────────────────────────────────────

  /**
   * Check whether an agent can transact a given amount against
   * their daily and monthly transaction limits.
   */
  static async checkLimits(agentId: string, amount: Decimal): Promise<LimitCheckResult> {
    const profile = await prisma.agentProfile.findUnique({ where: { userId: agentId } });

    if (!profile) {
      return { allowed: false, reason: 'Agent profile not found' };
    }

    if (!profile.isVerified) {
      return { allowed: false, reason: 'Agent not verified' };
    }

    // Check daily limit
    const todayStart = startOfDay();
    const todayVolume = await prisma.trade.aggregate({
      where: { senderId: agentId, createdAt: { gte: todayStart } },
      _sum: { tokenAmount: true },
    });
    const currentDaily = toDecimal(todayVolume._sum.tokenAmount?.toString() ?? '0');
    const dailyLimit = toDecimal(profile.dailyTransactionLimit);

    if (currentDaily.plus(amount).greaterThan(dailyLimit)) {
      return {
        allowed: false,
        reason: `Daily transaction limit exceeded. Limit: ${dailyLimit.toString()}, used today: ${currentDaily.toString()}.`,
      };
    }

    // Check monthly limit
    const monthStart = startOfMonth();
    const monthVolume = await prisma.trade.aggregate({
      where: { senderId: agentId, createdAt: { gte: monthStart } },
      _sum: { tokenAmount: true },
    });
    const currentMonthly = toDecimal(monthVolume._sum.tokenAmount?.toString() ?? '0');
    const monthlyLimit = toDecimal(profile.monthlyTransactionLimit);

    if (currentMonthly.plus(amount).greaterThan(monthlyLimit)) {
      return {
        allowed: false,
        reason: `Monthly transaction limit exceeded. Limit: ${monthlyLimit.toString()}, used this month: ${currentMonthly.toString()}.`,
      };
    }

    return { allowed: true };
  }

  // ───────────────────────────────────────────────────────────
  // Internal helpers
  // ───────────────────────────────────────────────────────────

  /**
   * Verify the user has the AGENT role.
   */
  private static async verifyAgentRole(userId: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (!user) throw new Error('User not found');
    if (user.role !== 'AGENT') throw new Error('User is not an agent');
  }

  /**
   * Get a beneficiary and verify the agent owns it. Throws if not found or not owned.
   */
  private static async getOwnedBeneficiary(agentId: string, beneficiaryId: string) {
    const beneficiary = await prisma.beneficiary.findUnique({
      where: { id: beneficiaryId },
    });

    if (!beneficiary) {
      throw new Error('Beneficiary not found');
    }

    if (beneficiary.agentId !== agentId) {
      throw new Error('You do not own this beneficiary');
    }

    return beneficiary;
  }
}
