import prisma from '../lib/db';
import { Decimal, toDecimal } from '../lib/decimal';
import logger from '../lib/logger';

export interface ComplianceCheckResult {
  allowed: boolean;
  reason?: string;
}

// TODO(compliance): Replace with a proper enum / DB-driven list once compliance requirements are finalized.
export type ComplianceFlagReason =
  | 'SUSPICIOUS_ACTIVITY'
  | 'VELOCITY_LIMIT'
  | 'BLOCKED_COUNTRY'
  | 'MANUAL_REVIEW'
  | 'AML_TRIGGER'
  | 'SANCTIONS_MATCH';

// TODO(compliance): Maintain this list in the DB and allow admin configuration.
const BLOCKED_COUNTRIES = new Set<string>([
  'KP', // North Korea
  'IR', // Iran
  'SY', // Syria
  'CU', // Cuba
]);

export class ComplianceService {
  // ───────────────────────────────────────────────────────────
  // Purchase check
  // ───────────────────────────────────────────────────────────

  /**
   * Determine whether a user is allowed to purchase tokens.
   *
   * MVP logic:
   * 1. User must not be FROZEN / SUSPENDED / CLOSED.
   * 2. Country must not be blocked.
   * 3. Country must have purchases enabled.
   * 4. For agents: verify agent is verified and within limits.
   *
   * TODO(production): Add velocity checks, KYC tier limits, daily/monthly caps.
   * TODO(compliance): Integrate with external sanctions screening API.
   */
  static async checkPurchaseAllowed(
    userId: string,
    countryCode: string,
    amount: Decimal,
  ): Promise<ComplianceCheckResult> {
    // 1. Frozen / inactive user check
    const userCheck = await ComplianceService.checkUserActive(userId);
    if (!userCheck.allowed) return userCheck;

    // 2. Blocked country
    if (BLOCKED_COUNTRIES.has(countryCode.toUpperCase())) {
      return { allowed: false, reason: 'Purchases are not available in your region.' };
    }

    // 3. Country-level purchase toggle
    const country = await prisma.country.findUnique({
      where: { code: countryCode.toUpperCase() },
    });

    if (!country) {
      return { allowed: false, reason: 'Country not recognized.' };
    }

    if (!country.purchaseEnabled) {
      return { allowed: false, reason: 'Purchases are currently disabled in your region.' };
    }

    // 4. Amount limits
    const minTokens = toDecimal(country.minPurchaseTokens);
    const maxTokens = toDecimal(country.maxPurchaseTokens);

    if (amount.lessThan(minTokens)) {
      return { allowed: false, reason: `Minimum purchase is ${minTokens.toString()} tokens.` };
    }

    if (amount.greaterThan(maxTokens)) {
      return { allowed: false, reason: `Maximum purchase is ${maxTokens.toString()} tokens.` };
    }

    // 5. Agent-specific checks
    const agentCheck = await ComplianceService.checkAgentAllowed(userId, amount);
    if (!agentCheck.allowed) return agentCheck;

    // TODO(production): velocity check – e.g., max N purchases per 24 h.
    // TODO(compliance): sanctions screening call here.

    return { allowed: true };
  }

  // ───────────────────────────────────────────────────────────
  // Trade check
  // ───────────────────────────────────────────────────────────

  /**
   * Determine whether a peer-to-peer trade is allowed.
   *
   * MVP logic:
   * 1. Both users must be active (not FROZEN / SUSPENDED / CLOSED).
   * 2. Neither user in a blocked country.
   * 3. For agent senders: verify agent is verified and within daily/monthly limits.
   *
   * TODO(production): Add velocity / daily limits, suspicious-pattern detection.
   * TODO(compliance): Cross-check both parties against sanctions lists.
   */
  static async checkTradeAllowed(
    senderId: string,
    recipientId: string,
    amount: Decimal,
  ): Promise<ComplianceCheckResult> {
    // 1. Both users active
    const senderCheck = await ComplianceService.checkUserActive(senderId);
    if (!senderCheck.allowed) return { allowed: false, reason: `Sender: ${senderCheck.reason}` };

    const recipientCheck = await ComplianceService.checkUserActive(recipientId);
    if (!recipientCheck.allowed) return { allowed: false, reason: `Recipient: ${recipientCheck.reason}` };

    // 2. Country checks for both parties
    const [sender, recipient] = await Promise.all([
      prisma.user.findUnique({ where: { id: senderId }, select: { countryCode: true } }),
      prisma.user.findUnique({ where: { id: recipientId }, select: { countryCode: true } }),
    ]);

    if (!sender || !recipient) {
      return { allowed: false, reason: 'User not found.' };
    }

    if (BLOCKED_COUNTRIES.has(sender.countryCode.toUpperCase())) {
      return { allowed: false, reason: 'Trading is not available in the sender\'s region.' };
    }

    if (BLOCKED_COUNTRIES.has(recipient.countryCode.toUpperCase())) {
      return { allowed: false, reason: 'Trading is not available in the recipient\'s region.' };
    }

    // 3. Country-level trade toggle
    const [senderCountry, recipientCountry] = await Promise.all([
      prisma.country.findUnique({ where: { code: sender.countryCode } }),
      prisma.country.findUnique({ where: { code: recipient.countryCode } }),
    ]);

    if (senderCountry && !senderCountry.tradeEnabled) {
      return { allowed: false, reason: 'Trading is currently disabled in the sender\'s region.' };
    }

    if (recipientCountry && !recipientCountry.tradeEnabled) {
      return { allowed: false, reason: 'Trading is currently disabled in the recipient\'s region.' };
    }

    // 4. Agent-specific checks for the sender
    const agentCheck = await ComplianceService.checkAgentAllowed(senderId, amount);
    if (!agentCheck.allowed) return agentCheck;

    // TODO(production): velocity / pattern detection.
    // TODO(compliance): dual-party sanctions screening.

    return { allowed: true };
  }

  // ───────────────────────────────────────────────────────────
  // Cashout check
  // ───────────────────────────────────────────────────────────

  /**
   * Determine whether a cashout is allowed.
   *
   * MVP logic:
   * 1. User must be active (not FROZEN / SUSPENDED / CLOSED).
   * 2. Country must have cashouts enabled.
   * 3. Amount within country limits.
   * 4. For agents: verify agent is verified and within limits.
   *
   * TODO(production): Require KYC verification above a threshold.
   * TODO(compliance): Enhanced due diligence for large cashouts.
   */
  static async checkCashoutAllowed(
    userId: string,
    amount: Decimal,
  ): Promise<ComplianceCheckResult> {
    const userCheck = await ComplianceService.checkUserActive(userId);
    if (!userCheck.allowed) return userCheck;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });

    if (!user) return { allowed: false, reason: 'User not found.' };

    if (BLOCKED_COUNTRIES.has(user.countryCode.toUpperCase())) {
      return { allowed: false, reason: 'Cashouts are not available in your region.' };
    }

    const country = await prisma.country.findUnique({
      where: { code: user.countryCode },
    });

    if (!country) {
      return { allowed: false, reason: 'Country not recognized.' };
    }

    if (!country.cashoutEnabled) {
      return { allowed: false, reason: 'Cashouts are not yet available in your region.' };
    }

    const minTokens = toDecimal(country.minCashoutTokens);
    const maxTokens = toDecimal(country.maxCashoutTokens);

    if (amount.lessThan(minTokens)) {
      return { allowed: false, reason: `Minimum cashout is ${minTokens.toString()} tokens.` };
    }

    if (amount.greaterThan(maxTokens)) {
      return { allowed: false, reason: `Maximum cashout is ${maxTokens.toString()} tokens.` };
    }

    // Agent-specific checks
    const agentCheck = await ComplianceService.checkAgentAllowed(userId, amount);
    if (!agentCheck.allowed) return agentCheck;

    // TODO(production): KYC tier check for amounts above threshold.
    // TODO(compliance): Enhanced due diligence trigger for large amounts.

    return { allowed: true };
  }

  // ───────────────────────────────────────────────────────────
  // Flag a transaction for manual review
  // ───────────────────────────────────────────────────────────

  /**
   * Flag a user/transaction for compliance review.
   * Stored as an audit log entry with a COMPLIANCE_FLAG action.
   *
   * TODO(production): Create a dedicated ComplianceFlag model with workflow status.
   * TODO(compliance): Integrate with case management system.
   */
  static async flagTransaction(
    userId: string,
    reason: ComplianceFlagReason,
    description: string,
    metadata?: object,
  ): Promise<void> {
    logger.warn(
      { userId, reason, description, metadata },
      'Compliance flag raised',
    );

    await prisma.auditLog.create({
      data: {
        actorId: 'SYSTEM',
        action: 'COMPLIANCE_FLAG',
        resource: 'USER',
        resourceId: userId,
        metadata: {
          reason,
          description,
          ...(metadata ?? {}),
        } as any,
      },
    });
  }

  // ───────────────────────────────────────────────────────────
  // Internal helpers
  // ───────────────────────────────────────────────────────────

  /**
   * Check that a user exists and has ACTIVE status.
   * Users with FROZEN, SUSPENDED, CLOSED, or PENDING_VERIFICATION status cannot transact.
   */
  private static async checkUserActive(userId: string): Promise<ComplianceCheckResult> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });

    if (!user) {
      return { allowed: false, reason: 'User not found.' };
    }

    if (user.status !== 'ACTIVE') {
      const statusMessages: Record<string, string> = {
        PENDING_VERIFICATION: 'Account is pending verification. Please verify your email first.',
        FROZEN: 'Account is frozen. Transactions are not permitted.',
        SUSPENDED: 'Account is suspended. Transactions are not permitted.',
        CLOSED: 'Account is closed. Transactions are not permitted.',
      };

      return {
        allowed: false,
        reason: statusMessages[user.status] ?? `Account is ${user.status.toLowerCase()}. Transactions are not permitted.`,
      };
    }

    return { allowed: true };
  }

  /**
   * Agent-specific compliance checks.
   * If the user is an AGENT, verify:
   * 1. Agent profile exists and is verified.
   * 2. Daily transaction limit is not exceeded.
   * 3. Monthly transaction limit is not exceeded.
   *
   * For non-agent users, this is a no-op (always allowed).
   */
  private static async checkAgentAllowed(
    userId: string,
    amount: Decimal,
  ): Promise<ComplianceCheckResult> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (!user || user.role !== 'AGENT') {
      return { allowed: true };
    }

    const profile = await prisma.agentProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      return { allowed: false, reason: 'Agent profile not found. Please contact support.' };
    }

    if (!profile.isVerified) {
      return { allowed: false, reason: 'Agent account is not yet verified. Transactions are not permitted.' };
    }

    // Check daily transaction limit
    const todayStart = startOfDay();
    const todayVolume = await prisma.trade.aggregate({
      where: { senderId: userId, createdAt: { gte: todayStart } },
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

    // Check monthly transaction limit
    const monthStart = startOfMonth();
    const monthVolume = await prisma.trade.aggregate({
      where: { senderId: userId, createdAt: { gte: monthStart } },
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
}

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
