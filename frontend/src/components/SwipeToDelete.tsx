/**
 * SwipeToDelete — deslizar la fila a la izquierda la borra directamente.
 * Mientras se arrastra se ve el fondo rojo; si se suelta pasado el umbral la
 * fila sale de pantalla y se llama a onDelete. Si no, vuelve a su lugar.
 * Funciona con dedo y mouse (pointer events).
 */

import { useRef, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';

interface SwipeToDeleteProps {
  children: ReactNode;
  onDelete: () => void;
}

const THRESHOLD = 110;

export default function SwipeToDelete({ children, onDelete }: SwipeToDeleteProps) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; axis: 'x' | 'y' | null } | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY, axis: null };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (s.axis === 'x') {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDragging(true);
      }
    }
    if (s.axis === 'x') setOffset(Math.min(0, dx));
  };

  const onPointerEnd = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.axis !== 'x') return;
    setDragging(false);
    if (offset <= -THRESHOLD) {
      setOffset(-(rowRef.current?.offsetWidth ?? 400));
      window.setTimeout(onDelete, 180);
    } else {
      setOffset(0);
    }
  };

  const armed = offset <= -THRESHOLD;

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-end pr-5 gap-2 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors ${
          armed ? 'bg-red-600' : 'bg-red-400'
        }`}
      >
        <Trash2 size={18} className={`transition-transform ${armed ? 'scale-125' : ''}`} />
        Borrar
      </div>
      <div
        ref={rowRef}
        className={`relative bg-surface touch-pan-y select-none ${dragging ? '' : 'transition-transform duration-200'}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {children}
      </div>
    </div>
  );
}
