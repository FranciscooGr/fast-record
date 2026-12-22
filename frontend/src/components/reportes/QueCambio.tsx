/** QueCambio — Categorías que más subieron y más bajaron contra el mes anterior. */

import { ArrowDownRight, ArrowLeftRight, ArrowUpRight } from 'lucide-react';

import type { CambioCategoria, ReporteMensual } from '../../hooks/useReporteMensual';
import { nombreMes } from '../../lib/fechas';
import { formatMonto } from '../../lib/money';
import Bloque, { BloqueVacio } from './Bloque';

interface ListaProps {
  tipo: 'suba' | 'baja';
  cambios: CambioCategoria[];
}

function Lista({ tipo, cambios }: ListaProps) {
  if (cambios.length === 0) return null;
  const sube = tipo === 'suba';
  const Flecha = sube ? ArrowUpRight : ArrowDownRight;

  return (
    <div>
      <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink-muted">
        {sube ? 'Subieron' : 'Bajaron'}
      </h3>
      <ul className="divide-y divide-night/10">
        {cambios.map((c) => (
          <li key={c.categoria} className="flex items-center gap-3 py-3">
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                sube ? 'bg-night text-volt' : 'bg-volt text-night'
              }`}
            >
              <Flecha size={16} strokeWidth={2.5} aria-hidden="true" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="min-w-0 break-words text-sm font-semibold text-night">{c.categoria}</span>
                <span className="text-sm font-bold text-night tabular-nums">
                  {sube ? '+' : '-'}{formatMonto(Math.abs(c.diferencia))}
                </span>
              </div>
              <p className="text-xs text-ink-muted tabular-nums">
                De {formatMonto(c.anterior)} a {formatMonto(c.actual)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function QueCambio({ reporte }: { reporte: ReporteMensual }) {
  const { hay_comparacion, en_curso, ritmo, cambios } = reporte;
  const anterior = nombreMes(ritmo.mes_anterior).toLowerCase();
  const sinCambios = cambios.subas.length === 0 && cambios.bajas.length === 0;

  let contenido;
  if (!hay_comparacion) {
    contenido = (
      <BloqueVacio
        title="Todavía no hay con qué comparar"
        detail="Hacen falta gastos en este mes y en el anterior."
      />
    );
  } else if (sinCambios) {
    contenido = <BloqueVacio title={`Gastaste lo mismo que en ${anterior} en cada categoría`} />;
  } else {
    contenido = (
      <div className="space-y-6">
        <Lista tipo="suba" cambios={cambios.subas} />
        <Lista tipo="baja" cambios={cambios.bajas} />
      </div>
    );
  }

  return (
    <Bloque
      icon={<ArrowLeftRight size={18} strokeWidth={2.5} />}
      title="Qué cambió"
      subtitle={
        hay_comparacion
          ? `Gastos por categoría contra ${en_curso ? 'el mismo tramo de ' : ''}${anterior}`
          : 'Gastos por categoría contra el mes anterior'
      }
    >
      {contenido}
    </Bloque>
  );
}
