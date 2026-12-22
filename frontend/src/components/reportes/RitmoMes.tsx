/** RitmoMes — "¿Cómo vengo este mes?": egresos acumulados contra el mes anterior. */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { TrendingUp } from 'lucide-react';

import type { ReporteMensual } from '../../hooks/useReporteMensual';
import { diasDelMes, nombreMes } from '../../lib/fechas';
import { formatMonto } from '../../lib/money';
import Bloque, { BloqueVacio } from './Bloque';
import {
  ALTO_GRAFICO,
  ANCHO_EJE_Y,
  COLOR_COBALT,
  COLOR_GRILLA,
  COLOR_NIGHT,
  TICK,
  montoCompacto,
} from './grafico';

const TRAZO_ACTUAL = { stroke: COLOR_NIGHT, strokeWidth: 3.5 };
const TRAZO_ANTERIOR = { stroke: COLOR_COBALT, strokeWidth: 1.75, strokeDasharray: '5 4' };

function frase(reporte: ReporteMensual): string {
  const { en_curso, dia_corte, ritmo } = reporte;
  if (ritmo.diferencia === null) return 'Todavía no hay un mes anterior con qué comparar.';

  const mes = nombreMes(reporte.mes).toLowerCase();
  const anterior = nombreMes(ritmo.mes_anterior).toLowerCase();
  const inicio = en_curso ? `Al día ${dia_corte} llevás` : `En ${mes} gastaste`;
  if (ritmo.diferencia === 0) {
    return `${inicio} ${en_curso ? 'gastado lo mismo' : 'lo mismo'} que en ${anterior}.`;
  }
  const sentido = ritmo.diferencia < 0 ? 'menos' : 'más';
  return `${inicio} ${formatMonto(Math.abs(ritmo.diferencia))} ${sentido} que en ${anterior}.`;
}

function descripcion({ mes, dia_corte, balance, ritmo }: ReporteMensual): string {
  const partes = [
    `Gastos acumulados. ${nombreMes(mes)}: ${formatMonto(balance.egresos)} al día ${dia_corte}.`,
  ];
  const totalAnterior = ritmo.acumulado_anterior.at(-1);
  if (totalAnterior !== undefined) {
    partes.push(`${nombreMes(ritmo.mes_anterior)}: ${formatMonto(totalAnterior)} en el mes completo.`);
  }
  return partes.join(' ');
}

function Referencia({ label, trazo }: { label: string; trazo: typeof TRAZO_ACTUAL }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width="28" height="6" aria-hidden="true">
        <line x1="0" y1="3" x2="28" y2="3" {...trazo} />
      </svg>
      {label}
    </span>
  );
}

export default function RitmoMes({ reporte }: { reporte: ReporteMensual }) {
  const { mes, dia_corte, hay_comparacion, balance, ritmo } = reporte;
  const { acumulado_actual, acumulado_anterior } = ritmo;

  const dias = Math.max(diasDelMes(mes), acumulado_anterior.length);
  const puntos = Array.from({ length: dias }, (_, i) => ({
    dia: i + 1,
    actual: acumulado_actual[i],
    anterior: acumulado_anterior[i],
  }));

  return (
    <Bloque
      icon={<TrendingUp size={18} strokeWidth={2.5} />}
      title="¿Cómo vengo este mes?"
      subtitle={`Gastos acumulados día a día en ${nombreMes(mes).toLowerCase()}`}
    >
      {balance.egresos === 0 ? (
        <BloqueVacio title={`No hay gastos registrados en ${nombreMes(mes).toLowerCase()}`} />
      ) : (
        <>
          <p className="text-base font-semibold text-night mb-5 break-words">{frase(reporte)}</p>

          <div role="img" aria-label={descripcion(reporte)}>
            <ResponsiveContainer width="100%" height={ALTO_GRAFICO}>
              <LineChart
                data={puntos}
                margin={{ top: 8, right: 10, bottom: 0, left: 6 }}
                accessibilityLayer={false}
              >
                <CartesianGrid vertical={false} stroke={COLOR_GRILLA} />
                <XAxis
                  dataKey="dia"
                  type="number"
                  domain={[1, dias]}
                  ticks={[1, 8, 15, 22, dias]}
                  tick={TICK}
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
                {hay_comparacion && (
                  <Line
                    dataKey="anterior"
                    type="linear"
                    {...TRAZO_ANTERIOR}
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                )}
                <Line
                  dataKey="actual"
                  type="linear"
                  {...TRAZO_ACTUAL}
                  // Solo el último día: ubica el corte y hace visible la línea el día 1.
                  dot={({ key, cx, cy, index }) =>
                    index === dia_corte - 1 ? (
                      <circle key={key} cx={cx} cy={cy} r={5} fill={COLOR_NIGHT} />
                    ) : (
                      <g key={key} />
                    )
                  }
                  activeDot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs font-semibold text-night">
            <Referencia label={nombreMes(mes)} trazo={TRAZO_ACTUAL} />
            {hay_comparacion && (
              <Referencia label={nombreMes(ritmo.mes_anterior)} trazo={TRAZO_ANTERIOR} />
            )}
          </div>
        </>
      )}
    </Bloque>
  );
}
