import Decimal from 'decimal.js';

export class CurrencyUtil {
  /**
   * Formatea un valor numérico o Decimal a moneda oficial Euro (€) en español (es-ES)
   * Ejemplo: 1234.5 -> "1.234,50 €"
   */
  static formatEUR(value: number | string | Decimal | null | undefined): string {
    if (value === null || value === undefined) return '0,00 €';
    const num = typeof value === 'object' && 'toNumber' in value ? (value as Decimal).toNumber() : Number(value);
    if (isNaN(num)) return '0,00 €';

    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  }

  /**
   * Formatea un valor numérico a formato estándar con decimales y separadores de miles
   * Ejemplo: 1234.5 -> "1.234,50"
   */
  static formatNumberES(value: number | string | Decimal | null | undefined): string {
    if (value === null || value === undefined) return '0,00';
    const num = typeof value === 'object' && 'toNumber' in value ? (value as Decimal).toNumber() : Number(value);
    if (isNaN(num)) return '0,00';

    return new Intl.NumberFormat('es-ES', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  }
}
