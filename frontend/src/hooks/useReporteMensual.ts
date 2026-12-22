/**
 * useReporteMensual — GET /api/v1/users/me/reports/monthly.
 *
 * Una clave SWR por mes y sin `keepPreviousData`: al cambiar de mes nunca se
 * ven datos de otro.
 */

import useSWR from 'swr';
import { swrFetcher } from '../lib/api';

/* Tipos del contrato (ReporteMensualResponse en el backend) */

export interface RitmoMesData {
  mes_anterior: string;
  /** El índice i es el día i + 1; siempre `dia_corte` elementos. */
  acumulado_actual: number[];
  /** Mes anterior completo; vacío si no hay comparación. */
  acumulado_anterior: number[];
  egresos_comparables: number | null;
  /** Negativa si gastó menos que en el tramo comparable. */
  diferencia: number | null;
}

export interface MesSerie {
  mes: string;
  ingresos: number;
  egresos: number;
  /** null: el mes no tiene movimientos. */
  ahorro: number | null;
}

export interface CambioCategoria {
  categoria: string;
  actual: number;
  anterior: number;
  diferencia: number;
}

export interface HormigaData {
  limite: number;
  total: number;
  cantidad: number;
  porcentaje: number;
  grupos: { nombre: string; cantidad: number; total: number }[];
  resto: { cantidad: number; total: number } | null;
}

export interface ReporteMensual {
  mes: string;
  en_curso: boolean;
  dia_corte: number;
  hay_comparacion: boolean;
  balance: { ingresos: number; egresos: number; neto: number };
  ritmo: RitmoMesData;
  meses: MesSerie[];
  cambios: { subas: CambioCategoria[]; bajas: CambioCategoria[] };
  hormiga: HormigaData;
}

export function useReporteMensual(mes: string) {
  const { data, isLoading, mutate } = useSWR<ReporteMensual>(
    `/api/v1/users/me/reports/monthly?month=${mes}`,
    swrFetcher<ReporteMensual>,
    {
      revalidateOnFocus: false,
      dedupingInterval: 5000,
      // El reintento es manual: el automático alternaría error y esqueleto.
      shouldRetryOnError: false,
    },
  );

  return {
    reporte: data ?? null,
    isLoading,
    reintentar: () => void mutate(),
  };
}
