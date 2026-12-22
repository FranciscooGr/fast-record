/**
 * MesSelector — Navegación ‹ mes › de Reportes, con el estilo de PeriodSelector.
 * Presentacional: el mes elegido (`YYYY-MM`) vive en la página.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MES_MINIMO, nombreMes, sumarMeses } from '../../lib/fechas';

const BOTON =
  'w-9 h-9 rounded-full flex items-center justify-center text-night hover:bg-night/10 active:scale-95 transition disabled:opacity-25 disabled:pointer-events-none';

interface MesSelectorProps {
  mes: string;
  mesActual: string;
  onChange: (mes: string) => void;
}

export default function MesSelector({ mes, mesActual, onChange }: MesSelectorProps) {
  return (
    <div className="flex items-center justify-between rounded-full border-2 border-night p-1">
      <button
        type="button"
        onClick={() => onChange(sumarMeses(mes, -1))}
        disabled={mes <= MES_MINIMO}
        aria-label="Mes anterior"
        className={BOTON}
      >
        <ChevronLeft size={20} strokeWidth={2.5} />
      </button>
      <span
        aria-live="polite"
        className="font-display text-sm font-bold uppercase tracking-wider text-night select-none"
      >
        {nombreMes(mes)} {mes.slice(0, 4)}
      </span>
      <button
        type="button"
        onClick={() => onChange(sumarMeses(mes, 1))}
        disabled={mes >= mesActual}
        aria-label="Mes siguiente"
        className={BOTON}
      >
        <ChevronRight size={20} strokeWidth={2.5} />
      </button>
    </div>
  );
}
