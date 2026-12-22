/** Formatea un monto en la moneda del grupo (USD, ARS, BRL). */
export function formatMoney(monto: number, moneda: string): string {
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(monto);
  } catch {
    return `${moneda} ${monto.toFixed(2)}`;
  }
}

const FORMATO_MONTO = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
});

/** Formatea un monto personal con el formato de la app: `$40,000.00`. */
export function formatMonto(monto: number): string {
  return FORMATO_MONTO.format(monto);
}
