/**
 * FitAmount — Monto en una sola línea que achica la letra según su largo y el
 * ancho disponible. El alto queda fijo para no mover el resto del layout.
 */

import type { ReactNode } from 'react';

/** Ancho medio (en em) de un carácter de Space Grotesk bold, con margen. */
const CHAR_EM = 0.56;

interface FitAmountProps {
  /** Texto completo del monto: su largo define el tamaño. */
  text: string;
  /** Tamaño máximo de letra, en rem. */
  maxRem: number;
  className?: string;
  /** Contenido con formato propio (tamaños en em). Por defecto, `text`. */
  children?: ReactNode;
}

export default function FitAmount({ text, maxRem, className = '', children }: FitAmountProps) {
  const fitCqw = 100 / (Math.max(text.length, 1) * CHAR_EM);
  return (
    <span
      className={`flex w-full min-w-0 items-end font-display font-bold leading-none tracking-tight ${className}`}
      style={{ containerType: 'inline-size', height: `${maxRem}rem` }}
    >
      <span
        className="flex items-start whitespace-nowrap"
        style={{ fontSize: `min(${maxRem}rem, ${fitCqw.toFixed(2)}cqw)` }}
      >
        {children ?? text}
      </span>
    </span>
  );
}
