/**
 * PeriodSelector — Control segmentado unificado Día / Mes / Año
 * con navegación ‹ período ›. Componente presentacional: el estado vive
 * en la página.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';

export type Periodo = 'day' | 'month' | 'year';

const TABS: { key: Periodo; label: string }[] = [
  { key: 'day', label: 'Día' },
  { key: 'month', label: 'Mes' },
  { key: 'year', label: 'Año' },
];

interface PeriodSelectorProps {
  periodo: Periodo;
  label: string;
  canGoNext: boolean;
  onPeriodoChange: (p: Periodo) => void;
  onPrev: () => void;
  onNext: () => void;
}

export default function PeriodSelector({
  periodo,
  label,
  canGoNext,
  onPeriodoChange,
  onPrev,
  onNext,
}: PeriodSelectorProps) {
  return (
    <div className="space-y-3">
      <div
        role="tablist"
        aria-label="Período"
        className="inline-flex w-full rounded-full border-2 border-night p-1"
      >
        {TABS.map((tab) => {
          const active = periodo === tab.key;
          return (
            <button
              key={tab.key}
              id={`tab-${tab.key}`}
              role="tab"
              aria-selected={active}
              onClick={() => onPeriodoChange(tab.key)}
              className={`flex-1 py-2 rounded-full font-display text-xs font-bold uppercase tracking-wider transition-colors ${
                active ? 'bg-night text-volt' : 'text-night hover:bg-night/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <button
          id="period-prev"
          onClick={onPrev}
          aria-label="Período anterior"
          className="w-9 h-9 rounded-full flex items-center justify-center text-night hover:bg-night/10 active:scale-95 transition"
        >
          <ChevronLeft size={20} strokeWidth={2.5} />
        </button>
        <span className="font-display text-sm font-bold uppercase tracking-wider text-night select-none">
          {label}
        </span>
        <button
          id="period-next"
          onClick={onNext}
          disabled={!canGoNext}
          aria-label="Período siguiente"
          className="w-9 h-9 rounded-full flex items-center justify-center text-night hover:bg-night/10 active:scale-95 transition disabled:opacity-25 disabled:pointer-events-none"
        >
          <ChevronRight size={20} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
