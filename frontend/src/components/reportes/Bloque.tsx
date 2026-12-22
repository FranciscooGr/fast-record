/** Bloque — Sección de Reportes con ícono, título y subtítulo. */

import type { ReactNode } from 'react';

interface BloqueProps {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export default function Bloque({ icon, title, subtitle, children }: BloqueProps) {
  return (
    <section className="py-8 border-b border-night/10 last:border-b-0">
      <div className="flex items-center gap-3 mb-5">
        <span className="w-9 h-9 rounded-full bg-volt text-night flex items-center justify-center flex-shrink-0">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold text-night leading-tight">{title}</h2>
          {subtitle && <p className="text-xs font-medium text-ink-muted">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Estado vacío de un bloque. */
export function BloqueVacio({ title, detail }: { title: string; detail?: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-night">{title}</p>
      {detail && <p className="text-xs text-ink-muted mt-1">{detail}</p>}
    </div>
  );
}
