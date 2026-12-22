/**
 * ErrorState — bloque de error con el estilo de la app (night + volt),
 * con botón opcional para reintentar.
 */

import { RotateCw, WifiOff } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export default function ErrorState({ title = 'Algo salió mal', message, onRetry, retryLabel = 'Reintentar' }: ErrorStateProps) {
  return (
    <div role="alert" className="w-full max-w-sm mx-auto rounded-3xl bg-night text-white p-6 text-center">
      <div className="mx-auto mb-4 w-14 h-14 rounded-full bg-volt text-night flex items-center justify-center">
        <WifiOff size={24} strokeWidth={2.5} />
      </div>
      <p className="font-display text-xl font-bold text-volt">{title}</p>
      <p className="mt-2 text-sm text-white/70">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-volt text-night px-5 py-3 font-display text-xs font-bold uppercase tracking-wider active:scale-95 transition"
        >
          <RotateCw size={14} strokeWidth={2.75} /> {retryLabel}
        </button>
      )}
    </div>
  );
}
