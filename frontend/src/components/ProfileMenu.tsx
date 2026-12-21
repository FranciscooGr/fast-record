/**
 * ProfileMenu — Ícono de perfil (arriba a la derecha) con acciones de cuenta:
 * resetear cuenta (opcional) y cerrar sesión.
 */

import { useState, useCallback } from 'react';
import { UserRound, LogOut, Trash2 } from 'lucide-react';
import { logout } from '../lib/auth';

interface ProfileMenuProps {
  /** Si se pasa, muestra la opción "Resetear cuenta". */
  onResetAccount?: () => void;
  /** 'light' para usar sobre fondos oscuros (p. ej. hero cobalt). */
  tone?: 'dark' | 'light';
}

export default function ProfileMenu({ onResetAccount, tone = 'dark' }: ProfileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Perfil"
        aria-expanded={isOpen}
        className={`w-11 h-11 rounded-full border-2 flex items-center justify-center transition-colors active:scale-95 ${
          tone === 'light'
            ? 'border-white/40 text-white hover:border-white hover:bg-white hover:text-cobalt'
            : 'border-night text-night hover:bg-night hover:text-volt'
        }`}
      >
        <UserRound size={20} strokeWidth={2.5} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} aria-hidden="true" />
          <div className="absolute right-0 top-14 z-50 w-56 rounded-2xl bg-night p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.25)]">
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
    </div>
  );
}
