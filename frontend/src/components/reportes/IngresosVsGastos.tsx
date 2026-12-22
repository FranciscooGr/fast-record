/** IngresosVsGastos — Ingresos, egresos y ahorro de los últimos 6 meses. */

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { BarChart3 } from 'lucide-react';

import type { MesSerie, ReporteMensual } from '../../hooks/useReporteMensual';
import { nombreMes } from '../../lib/fechas';
import { formatMonto } from '../../lib/money';
import Bloque, { BloqueVacio } from './Bloque';
import {
  ALTO_GRAFICO,
  ANCHO_EJE_Y,
  COLOR_GRILLA,
  COLOR_NIGHT,
  COLOR_VOLT,
  TICK,
  montoCompacto,
} from './grafico';

interface TickMesProps {
  x?: number | string;
  y?: number | string;
  payload?: { value: string };
  /** Mes en curso, que se marca como parcial. */
  mesParcial: string | null;
}

function TickMes({ x, y, payload, mesParcial }: TickMesProps) {
  if (!payload) return null;
  return (
    <text x={x} y={y} textAnchor="middle" {...TICK}>
      <tspan x={x} dy="0.8em">{nombreMes(payload.value, 'corto')}</tspan>
      {payload.value === mesParcial && (
        <tspan x={x} dy="1.2em" fontSize={10}>parcial</tspan>
      )}
    </text>
  );
}

function FilaMes({ fila, parcial }: { fila: MesSerie; parcial: boolean }) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-sm font-semibold text-night">
          {nombreMes(fila.mes)} {fila.mes.slice(0, 4)}
          {parcial && <span className="font-medium text-ink-muted"> (parcial)</span>}
        </span>
        {fila.ahorro === null ? (
          <span className="text-sm text-ink-muted">Sin datos</span>
        ) : (
          <span className="text-sm font-bold text-night tabular-nums">
            <span className="text-xs font-medium text-ink-muted">Ahorro </span>
            {formatMonto(fila.ahorro)}
          </span>
        )}
      </div>
      {fila.ahorro !== null && (
        <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-xs text-ink-muted tabular-nums">
          <span>Ingresos {formatMonto(fila.ingresos)}</span>
          <span>Gastos {formatMonto(fila.egresos)}</span>
        </div>
      )}
    </li>
  );
}

export default function IngresosVsGastos({ reporte }: { reporte: ReporteMensual }) {
  const { meses, en_curso, mes } = reporte;
  const mesParcial = en_curso ? mes : null;
  const hayPrevios = meses.some((m) => m.mes !== mes && m.ahorro !== null);

  return (
    <Bloque
      icon={<BarChart3 size={18} strokeWidth={2.5} />}
      title="Ingresos vs. gastos"
      subtitle={`6 meses, hasta ${nombreMes(mes).toLowerCase()}`}
    >
      {!hayPrevios ? (
        <BloqueVacio
          title="Todavía no hay meses anteriores para mostrar"
          detail="Cuando tengas movimientos en más de un mes, vas a ver acá cómo evolucionan."
        />
      ) : (
        <>
          {/* La lista de abajo tiene los mismos datos en texto. */}
          <div aria-hidden="true">
            <ResponsiveContainer width="100%" height={ALTO_GRAFICO}>
              <BarChart
                data={meses}
                margin={{ top: 8, right: 0, bottom: 0, left: 6 }}
                barGap={2}
                barCategoryGap="20%"
                accessibilityLayer={false}
              >
                <CartesianGrid vertical={false} stroke={COLOR_GRILLA} />
                <XAxis
                  dataKey="mes"
                  interval={0}
                  height={34}
                  tick={<TickMes mesParcial={mesParcial} />}
                  tickLine={false}
                  axisLine={{ stroke: COLOR_GRILLA }}
                />
                <YAxis
                  width={ANCHO_EJE_Y}
                  tickFormatter={montoCompacto}
                  tick={TICK}
                  tickLine={false}
                  axisLine={false}
                  tickCount={4}
                />
                <Bar
                  dataKey="ingresos"
                  fill={COLOR_VOLT}
                  stroke={COLOR_NIGHT}
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="egresos"
                  fill={COLOR_NIGHT}
                  stroke={COLOR_NIGHT}
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-3 flex gap-5 text-xs font-semibold text-night">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 border-2 border-night bg-volt" /> Ingresos
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 bg-night" /> Gastos
              </span>
            </div>
          </div>

          <ul className="mt-5 divide-y divide-night/10">
            {meses.map((fila) => (
              <FilaMes key={fila.mes} fila={fila} parcial={fila.mes === mesParcial} />
            ))}
          </ul>
        </>
      )}
    </Bloque>
  );
}
