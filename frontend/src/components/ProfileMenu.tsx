/**
 * ProfileMenu — Círculo de perfil al lado de la navbar; abre hacia arriba las
 * acciones de cuenta: instalar la app (si se puede), resetear cuenta (opcional)
 * y cerrar sesión.
 */

import { useState, useCallback } from 'react';
import { Download, UserRound, LogOut, Trash2 } from 'lucide-react';
import InstallSheet from './InstallSheet';
import { logout } from '../lib/auth';
import { useInstall } from '../lib/install';

interface ProfileMenuProps {
  /** Si se pasa, muestra la opción "Resetear cuenta". */
  onResetAccount?: () => void;
}

export default function ProfileMenu({ onResetAccount }: ProfileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  const { mode: installMode } = useInstall();
  const [installOpen, setInstallOpen] = useState(false);
  const closeInstall = useCallback(() => setInstallOpen(false), []);

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Perfil"
        aria-expanded={isOpen}
        className={`w-14 h-14 rounded-full border-2 border-night flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.12)] transition-colors active:scale-95 ${
          isOpen ? 'bg-night text-volt' : 'bg-white text-night hover:bg-night hover:text-volt'
        }`}
      >
        <UserRound size={20} strokeWidth={2.5} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} aria-hidden="true" />
          <div className="absolute right-0 bottom-full mb-2 z-50 w-56 rounded-2xl bg-night p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.25)]">
            {installMode && (
              <button
                type="button"
                onClick={() => {
                  close();
                  setInstallOpen(true);
                }}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-volt hover:bg-white/5 transition-colors"
              >
                <Download size={16} strokeWidth={2.5} />
                Instalar app
              </button>
            )}
            {onResetAccount && (
              <button
                type="button"
                onClick={() => {
                  close();
                  onResetAccount();
                }}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-red-400 hover:bg-white/5 transition-colors"
              >
                <Trash2 size={16} strokeWidth={2.5} />
                Resetear balance
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (window.confirm('¿Estás seguro de que deseas cerrar sesión?')) {
                  close();
                  logout();
                }
              }}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-white hover:bg-white/5 transition-colors"
            >
              <LogOut size={16} strokeWidth={2.5} />
              Cerrar sesión
            </button>
          </div>
        </>
      )}

      <InstallSheet open={installOpen} onClose={closeInstall} />
    </div>
  );
}
