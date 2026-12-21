/**
 * Grupos de gastos compartidos — tipos espejo de backend/app/schemas/grupos.py,
 * hooks SWR y funciones de mutación. Las mutaciones devuelven el detalle
 * recalculado: el caller hace `mutate(detalle, { revalidate: false })`.
 */

import useSWR, { mutate as globalMutate } from 'swr';
import { apiFetch, swrFetcher } from '../lib/api';

export type Moneda = 'USD' | 'ARS' | 'BRL';
export const MONEDAS: Moneda[] = ['USD', 'ARS', 'BRL'];

export interface Grupo {
  id: number;
  nombre: string;
  moneda: Moneda;
}

export interface GrupoResumen extends Grupo {
  cantidad_miembros: number;
  total_gastado: number;
  /** Tiene ≥ 1 gasto y no quedan transferencias pendientes. */
  saldado: boolean;
}

export interface Miembro {
  id: number;
  nombre: string;
}

export interface Gasto {
  id: number;
  descripcion: string;
  monto: number;
  fecha: string;
  pagador_id: number;
  participantes_ids: number[];
}

export interface Item {
  gasto_id: number;
  descripcion: string;
  monto: number;
}

export interface MiembroBalance {
  miembro_id: number;
  nombre: string;
  pagado: number;
  items: Item[];
  parte: number;
  pagos_hechos: number;
  pagos_recibidos: number;
  balance: number;
}

export interface Transferencia {
  de_id: number;
  de: string;
  para_id: number;
  para: string;
  monto: number;
}

export interface Resumen {
  total_gastado: number;
  miembros: MiembroBalance[];
  transferencias: Transferencia[];
}

/** Entrada de la línea de tiempo: gasto (pagador/descripcion) o pago (de/para/nota). */
export interface HistorialItem {
  tipo: 'gasto' | 'pago';
  id: number;
  fecha: string;
  monto: number;
  pagador_id: number | null;
  descripcion: string | null;
  de_id: number | null;
  para_id: number | null;
  nota: string | null;
}

export interface GrupoDetalle extends Grupo {
  puede_cambiar_moneda: boolean;
  miembros: Miembro[];
  gastos: Gasto[];
  resumen: Resumen;
  historial: HistorialItem[];
}

export const GRUPOS_KEY = '/api/v1/grupos';
export const grupoKey = (id: number | string) => `${GRUPOS_KEY}/${id}`;

const SWR_OPTS = { revalidateOnFocus: false } as const;

export function useGrupos() {
  return useSWR<GrupoResumen[]>(GRUPOS_KEY, swrFetcher<GrupoResumen[]>, SWR_OPTS);
}

export function useGrupo(id: number | string | undefined) {
  return useSWR<GrupoDetalle>(id ? grupoKey(id) : null, swrFetcher<GrupoDetalle>, SWR_OPTS);
}

/** Refresca el listado (totales/miembros) tras una mutación. */
export function revalidarListado() {
  return globalMutate(GRUPOS_KEY);
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await apiFetch(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (await res.json()) as T;
}

export function crearGrupo(nombre: string, moneda: Moneda) {
  return send<Grupo>(GRUPOS_KEY, 'POST', { nombre, moneda });
}

export function actualizarGrupo(id: number, cambios: { nombre?: string; moneda?: Moneda }) {
  return send<GrupoDetalle>(grupoKey(id), 'PUT', cambios);
}

export function eliminarGrupo(id: number) {
  return send<{ message: string; deleted_id: number }>(grupoKey(id), 'DELETE');
}

export function agregarMiembro(grupoId: number, nombre: string) {
  return send<GrupoDetalle>(`${grupoKey(grupoId)}/miembros`, 'POST', { nombre });
}

export function quitarMiembro(grupoId: number, miembroId: number) {
  return send<GrupoDetalle>(`${grupoKey(grupoId)}/miembros/${miembroId}`, 'DELETE');
}

export interface NuevoGasto {
  pagador_id: number;
  monto: string;
  descripcion: string;
  fecha?: string;
}

export function crearGasto(grupoId: number, gasto: NuevoGasto) {
  return send<GrupoDetalle>(`${grupoKey(grupoId)}/gastos`, 'POST', gasto);
}

export function eliminarGasto(grupoId: number, gastoId: number) {
  return send<GrupoDetalle>(`${grupoKey(grupoId)}/gastos/${gastoId}`, 'DELETE');
}

export interface NuevoPago {
  de_id: number;
  para_id: number;
  monto: string;
  fecha?: string;
  nota?: string;
}

export function crearPago(grupoId: number, pago: NuevoPago) {
  return send<GrupoDetalle>(`${grupoKey(grupoId)}/pagos`, 'POST', pago);
}

export function eliminarPago(grupoId: number, pagoId: number) {
  return send<GrupoDetalle>(`${grupoKey(grupoId)}/pagos/${pagoId}`, 'DELETE');
}

export function setParticipacion(
  grupoId: number,
  gastoId: number,
  miembroId: number,
  participa: boolean,
) {
  return send<GrupoDetalle>(
    `${grupoKey(grupoId)}/gastos/${gastoId}/participantes/${miembroId}`,
    participa ? 'PUT' : 'DELETE',
  );
}

/** Mensaje legible de un error de la API. */
export function errorMessage(err: unknown, fallback = 'Ocurrió un error. Intentá de nuevo.') {
  if (err && typeof err === 'object' && 'detail' in err) {
    const detail = (err as { detail: unknown }).detail;
    if (typeof detail === 'string' && detail) return detail;
  }
  return fallback;
}
