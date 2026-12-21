/** Formatea un monto en la moneda del grupo (USD, ARS, BRL). */
export function formatMoney(monto: number, moneda: string): string {
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(monto);
  } catch {
    return `${moneda} ${monto.toFixed(2)}`;
  }
}
