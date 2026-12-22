/**
 * PageHero — Cabecera de color de las tres pestañas (Inicio, Grupos, Reportes).
 *
 * La altura mínima es la misma en todas para que el bloque no "salte" al
 * cambiar de pestaña; solo crece si el contenido lo necesita (p. ej. un error
 * de formulario). Un hijo con `mt-auto` queda alineado al borde inferior.
 */

import type { ReactNode } from 'react';

interface PageHeroProps {
  tone: 'volt' | 'cobalt';
  children?: ReactNode;
}

export default function PageHero({ tone, children }: PageHeroProps) {
  return (
    <header
      className={`relative flex flex-col overflow-hidden rounded-b-[2rem] px-5 pb-8 ${
        tone === 'cobalt' ? 'bg-cobalt' : 'bg-volt'
      }`}
      style={{
        paddingTop: 'calc(1.25rem + env(safe-area-inset-top))',
        minHeight: 'calc(28rem + env(safe-area-inset-top))',
      }}
    >
      {tone === 'cobalt' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 14px)' }}
        />
      )}
      <div className="relative flex w-full max-w-xl flex-1 flex-col mx-auto">{children}</div>
    </header>
  );
}
