import Decimal from 'decimal.js';

export class DecimalUtil {
  static toDecimal(value: string | number | Decimal): Decimal {
    return new Decimal(value || 0);
  }

  static round(value: string | number | Decimal): Decimal {
    return new Decimal(value || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }

  static toString(value: string | number | Decimal): string {
    return new Decimal(value || 0).toFixed(2);
  }

  static equals(a: string | number | Decimal, b: string | number | Decimal): boolean {
    return new Decimal(a || 0).equals(new Decimal(b || 0));
  }
}
