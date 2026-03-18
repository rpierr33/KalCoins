import prisma from '../lib/db';
import { Decimal, ZERO, toDecimal, isPositive } from '../lib/decimal';

export interface FeeCalculation {
  gross: Decimal;
  fee: Decimal;
  net: Decimal;
  rate: Decimal;
}

export interface FeeRates {
  purchaseRate: Decimal;
  tradeRate: Decimal;
  cashoutRate: Decimal;
}

export class FeeService {
  /**
   * Retrieve the active FeeConfig for a given fee type.
   * Throws if no active config is found.
   */
  static async getActiveFeeConfig(feeType: 'PURCHASE' | 'TRADE' | 'CASHOUT') {
    const config = await prisma.feeConfig.findFirst({
      where: { feeType, isActive: true },
    });

    if (!config) {
      throw new Error(`No active fee configuration found for type: ${feeType}`);
    }

    return config;
  }

  /**
   * Pure fee calculation: fee = amount * rate, net = amount - fee.
   * Applies min/max fee constraints when provided.
   * All math uses decimal.js -- never inline fee math elsewhere.
   */
  static calculateFee(
    amount: Decimal,
    rate: Decimal,
    minFee?: Decimal | null,
    maxFee?: Decimal | null,
  ): FeeCalculation {
    if (!isPositive(amount)) {
      throw new Error('Fee calculation requires a positive amount');
    }

    let fee = amount.mul(rate);

    // Enforce minimum fee
    if (minFee && fee.lessThan(minFee)) {
      fee = minFee;
    }

    // Enforce maximum fee
    if (maxFee && fee.greaterThan(maxFee)) {
      fee = maxFee;
    }

    // Fee cannot exceed the amount
    if (fee.greaterThan(amount)) {
      fee = amount;
    }

    const net = amount.minus(fee);

    return { gross: amount, fee, net, rate };
  }

  // ───────────────────────────────────────────────────────────
  // Role-aware fee rates
  // ───────────────────────────────────────────────────────────

  /**
   * Get fee rates based on user role.
   *
   * - AGENT users: look for agent-specific AgentFeeConfig first,
   *   then fall back to the default AgentFeeConfig, then fall back
   *   to standard FeeConfig rates.
   * - All other roles: use the standard FeeConfig rates.
   */
  static async getFeeRatesForUser(userId: string): Promise<FeeRates> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (!user) throw new Error('User not found');

    if (user.role === 'AGENT') {
      // Look for agent-specific fee config first
      const agentFee = await prisma.agentFeeConfig.findFirst({
        where: { agentId: userId, isActive: true },
      });
      if (agentFee) {
        return {
          purchaseRate: toDecimal(agentFee.purchaseRate),
          tradeRate: toDecimal(agentFee.tradeRate),
          cashoutRate: toDecimal(agentFee.cashoutRate),
        };
      }

      // Fall back to default agent config
      const defaultAgentFee = await prisma.agentFeeConfig.findFirst({
        where: { isDefault: true, isActive: true },
      });
      if (defaultAgentFee) {
        return {
          purchaseRate: toDecimal(defaultAgentFee.purchaseRate),
          tradeRate: toDecimal(defaultAgentFee.tradeRate),
          cashoutRate: toDecimal(defaultAgentFee.cashoutRate),
        };
      }
    }

    // Regular user rates from FeeConfig
    const [purchaseConfig, tradeConfig, cashoutConfig] = await Promise.all([
      FeeService.getActiveFeeConfig('PURCHASE'),
      FeeService.getActiveFeeConfig('TRADE'),
      FeeService.getActiveFeeConfig('CASHOUT'),
    ]);

    return {
      purchaseRate: toDecimal(purchaseConfig.percentage),
      tradeRate: toDecimal(tradeConfig.percentage),
      cashoutRate: toDecimal(cashoutConfig.percentage),
    };
  }

  // ───────────────────────────────────────────────────────────
  // Standard fee methods (no user context)
  // ───────────────────────────────────────────────────────────

  /**
   * Calculate the purchase fee for a given token amount.
   */
  static async getPurchaseFee(amount: Decimal): Promise<FeeCalculation> {
    const config = await FeeService.getActiveFeeConfig('PURCHASE');
    return FeeService.calculateFee(
      amount,
      toDecimal(config.percentage),
      config.minFee ? toDecimal(config.minFee) : null,
      config.maxFee ? toDecimal(config.maxFee) : null,
    );
  }

  /**
   * Calculate the trade fee for a given token amount.
   */
  static async getTradeFee(amount: Decimal): Promise<FeeCalculation> {
    const config = await FeeService.getActiveFeeConfig('TRADE');
    return FeeService.calculateFee(
      amount,
      toDecimal(config.percentage),
      config.minFee ? toDecimal(config.minFee) : null,
      config.maxFee ? toDecimal(config.maxFee) : null,
    );
  }

  /**
   * Calculate the cashout fee for a given token amount.
   */
  static async getCashoutFee(amount: Decimal): Promise<FeeCalculation> {
    const config = await FeeService.getActiveFeeConfig('CASHOUT');
    return FeeService.calculateFee(
      amount,
      toDecimal(config.percentage),
      config.minFee ? toDecimal(config.minFee) : null,
      config.maxFee ? toDecimal(config.maxFee) : null,
    );
  }

  // ───────────────────────────────────────────────────────────
  // Role-aware fee methods (accept userId)
  // ───────────────────────────────────────────────────────────

  /**
   * Calculate the purchase fee for a given token amount, using the
   * user's role-specific rate if applicable (e.g., agent reduced rates).
   */
  static async getPurchaseFeeForUser(amount: Decimal, userId: string): Promise<FeeCalculation> {
    const rates = await FeeService.getFeeRatesForUser(userId);
    return FeeService.calculateFee(amount, rates.purchaseRate);
  }

  /**
   * Calculate the trade fee for a given token amount, using the
   * user's role-specific rate if applicable (e.g., agent reduced rates).
   */
  static async getTradeFeeForUser(amount: Decimal, userId: string): Promise<FeeCalculation> {
    const rates = await FeeService.getFeeRatesForUser(userId);
    return FeeService.calculateFee(amount, rates.tradeRate);
  }

  /**
   * Calculate the cashout fee for a given token amount, using the
   * user's role-specific rate if applicable (e.g., agent reduced rates).
   */
  static async getCashoutFeeForUser(amount: Decimal, userId: string): Promise<FeeCalculation> {
    const rates = await FeeService.getFeeRatesForUser(userId);
    return FeeService.calculateFee(amount, rates.cashoutRate);
  }
}
