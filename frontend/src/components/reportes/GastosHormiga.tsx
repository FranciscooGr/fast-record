/** GastosHormiga — Gastos chicos del mes y en qué se van. */

import { Bug } from 'lucide-react';

import type { ReporteMensual } from '../../hooks/useReporteMensual';
import { nombreMes } from '../../lib/fechas';
import { formatMonto } from '../../lib/money';
import FitAmount from '../FitAmount';
import Bloque, { BloqueVacio } from './Bloque';

interface FilaProps {
  nombre: string;
  cantidad: number;
  total: number;
}

function Fila({ nombre, cantidad, total }: FilaProps) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-night line-clamp-2 break-words">{nombre}</p>
        <p className="text-xs text-ink-muted">{cantidad} {cantidad === 1 ? 'vez' : 'veces'}</p>
      </div>
      <span className="flex-shrink-0 text-sm font-bold text-night tabular-nums">{formatMonto(total)}</span>
    </li>
  );
}

export default function GastosHormiga({ reporte }: { reporte: ReporteMensual }) {
  const { limite, total, cantidad, porcentaje, grupos, resto } = reporte.hormiga;

  return (
    <Bloque
      icon={<Bug size={18} strokeWidth={2.5} />}
      title="Gastos hormiga"
      subtitle={`Gastos de menos de ${formatMonto(limite)}`}
    >
      {cantidad === 0 ? (
        <BloqueVacio title={`No hay gastos hormiga en ${nombreMes(reporte.mes).toLowerCase()}`} />
      ) : (
        <>
          <p className="text-night">
            <FitAmount text={formatMonto(total)} maxRem={2.25} />
          </p>
          <p className="text-sm text-ink-muted mt-2">
            {cantidad} {cantidad === 1 ? 'gasto' : 'gastos'}, el {porcentaje.toFixed(1)}% de lo que gastaste en el mes
          </p>
          <ul className="mt-4 divide-y divide-night/10">
            {grupos.map((g) => (
              <Fila key={g.nombre} {...g} />
            ))}
            {resto && <Fila nombre="Resto" {...resto} />}
          </ul>
        </>
      )}
    </Bloque>
  );
}
