/**
 * InstallSheet — Invita a agregar la app a la pantalla de inicio: botón
 * nativo donde el navegador lo permite, pasos manuales en iOS.
 */

import { Share, SquarePlus } from 'lucide-react';
import Sheet from './grupos/Sheet';
import { buttonClass } from './grupos/styles';
import { promptInstall, useInstall } from '../lib/install';

interface InstallSheetProps {
  open: boolean;
  onClose: () => void;
}

export default function InstallSheet({ open, onClose }: InstallSheetProps) {
  const { mode } = useInstall();

  const handleInstall = () => {
    void promptInstall().catch(() => undefined).finally(onClose);
  };

  return (
    <Sheet open={open && mode !== null} title="Llevá FastRecord en tu inicio" onClose={onClose}>
      <div className="flex items-center gap-4 mb-5">
        <img src="/logo.svg" alt="" width={56} height={56} className="w-14 h-14 rounded-2xl border-2 border-night flex-shrink-0" />
        <p className="text-sm font-medium text-ink-muted">
          Abrila con un toque, como cualquier otra app, y cargá tus gastos al momento.
        </p>
      </div>

      {mode === 'ios' && (
        <ol className="mb-5 space-y-3 rounded-2xl border-2 border-night bg-white p-4 text-sm font-medium text-night">
          <li className="flex items-center gap-3">
            <Share size={20} strokeWidth={2.5} className="flex-shrink-0" />
            <span>
              Tocá <strong>Compartir</strong> en el navegador. Si no lo ves, está en el menú <strong>···</strong>
            </span>
          </li>
          <li className="flex items-center gap-3">
            <SquarePlus size={20} strokeWidth={2.5} className="flex-shrink-0" />
            <span>
              Elegí <strong>Agregar a inicio</strong> y confirmá
            </span>
          </li>
        </ol>
      )}

      <div className="flex flex-col gap-2">
        {mode === 'prompt' && (
          <button type="button" onClick={handleInstall} className={buttonClass}>
            Instalar app
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-3 rounded-xl font-display text-sm font-bold uppercase tracking-wider text-night/70 hover:bg-night/5"
        >
          {mode === 'ios' ? 'Entendido' : 'Ahora no'}
        </button>
      </div>
    </Sheet>
  );
}
