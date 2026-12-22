/**
 * Fechas en hora de Argentina. Los meses se manejan como strings `YYYY-MM`,
 * sin `Date`, para no depender de la zona horaria del dispositivo.
 */

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const FORMATO_AR = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Primer mes que acepta la API de reportes. */
export const MES_MINIMO = '2000-01';

/** Día actual en Argentina, `YYYY-MM-DD`. */
export function hoyAr(): string {
  const partes = FORMATO_AR.formatToParts(new Date());
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

/** Mes actual en Argentina, `YYYY-MM`. */
export function mesActualAr(): string {
  return hoyAr().slice(0, 7);
}

/**
 * Día actual en Argentina como `Date` local a las 12:00: al mediodía ningún
 * cambio de hora del dispositivo corre el día.
 */
export function hoyArDate(): Date {
  const [anio, mes, dia] = hoyAr().split('-').map(Number);
  return new Date(anio, mes - 1, dia, 12);
}

export function sumarMeses(mes: string, cantidad: number): string {
  const [anio, numero] = mes.split('-').map(Number);
  const indice = anio * 12 + (numero - 1) + cantidad;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

export function diasDelMes(mes: string): number {
  const [anio, numero] = mes.split('-').map(Number);
  if (numero === 2) {
    const bisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
    return bisiesto ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(numero) ? 30 : 31;
}

/** Nombre del mes con mayúscula inicial: "Noviembre", o "Nov" en formato corto. */
export function nombreMes(mes: string, formato: 'largo' | 'corto' = 'largo'): string {
  const nombre = MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
  return formato === 'corto' ? nombre.slice(0, 3) : nombre;
}
