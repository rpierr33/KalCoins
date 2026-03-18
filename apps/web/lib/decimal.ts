import Decimal from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);

export function toDecimal(value: string | number | Decimal): Decimal {
  return new Decimal(value);
}

export function formatTokens(value: Decimal | string): string {
  return new Decimal(value).toFixed(8);
}

export function formatDisplay(value: Decimal | string, decimals: number = 2): string {
  return new Decimal(value).toFixed(decimals);
}

export function isPositive(value: Decimal): boolean {
  return value.greaterThan(ZERO);
}

export function isNonNegative(value: Decimal): boolean {
  return value.greaterThanOrEqualTo(ZERO);
}

export { Decimal };
