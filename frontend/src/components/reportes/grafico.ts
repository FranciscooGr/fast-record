/** Estilo y formato compartidos por los gráficos de Reportes. */

export const COLOR_NIGHT = '#141414';
export const COLOR_COBALT = '#3B37D4';
export const COLOR_VOLT = '#DFF52A';
export const COLOR_GRILLA = 'rgba(20, 20, 20, 0.1)';

export const TICK = { fontSize: 11, fontWeight: 600, fill: '#5a6e5a' };

export const ALTO_GRAFICO = 208;
/** El eje mide sus etiquetas: con montos enormes un ancho fijo las cortaba. */
export const ANCHO_EJE_Y = 'auto';

/** Monto corto para el eje: 950, 120k, 1.5M, 2B (billones, 10^12). */
export function montoCompacto(valor: number): string {
  if (valor >= 1_000_000_000_000) return `${Number((valor / 1_000_000_000_000).toFixed(1))}B`;
  if (valor >= 1_000_000) return `${Number((valor / 1_000_000).toFixed(1))}M`;
  if (valor >= 1_000) return `${Number((valor / 1_000).toFixed(1))}k`;
  return String(Math.round(valor));
}
