/**
 * Navbar — Navegación global como barra flotante inferior (pill).
 *
 * Tres destinos: Inicio, Grupos y Reportes. Al lado, en un círculo separado,
 * ProfileMenu con las acciones de cuenta (cerrar sesión, resetear).
 *
 * Las páginas que la usan deben dejar padding-bottom suficiente (clase pb-nav de index.css)
 * para que el contenido no quede tapado.
 */

import { Link, useLocation } from 'react-router-dom';
import { Home, BarChart3, Users } from 'lucide-react';
import ProfileMenu from './ProfileMenu';

const NAV_LINKS = [
  { to: '/', label: 'Inicio', icon: Home, matchEnd: true },
  { to: '/grupos', label: 'Grupos', icon: Users, matchEnd: false },
  { to: '/reports', label: 'Reportes', icon: BarChart3, matchEnd: false },
] as const;

interface NavbarProps {
  /** Si se pasa, el menú de perfil ofrece "Resetear balance". */
  onResetAccount?: () => void;
}

export default function Navbar({ onResetAccount }: NavbarProps) {
  const location = useLocation();

  return (
    <div
      className="fixed inset-x-0 z-40 flex items-center justify-center gap-2 px-4 pointer-events-none"
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
    >
      <nav
        aria-label="Navegación principal"
        className="pointer-events-auto grid h-14 w-full max-w-[21rem] grid-cols-3 gap-1 p-1 rounded-full bg-white border-2 border-night shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
        {NAV_LINKS.map(({ to, label, icon: Icon, matchEnd }) => {
          const isActive = matchEnd
            ? location.pathname === to
            : location.pathname.startsWith(to);

          return (
            <Link
              key={to}
              to={to}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center justify-center flex-col sm:flex-row gap-0.5 sm:gap-1.5 min-w-0 rounded-full font-display text-[10px] sm:text-xs font-bold uppercase tracking-wide transition-colors active:scale-95 ${
                isActive
                  ? 'bg-night text-volt'
                  : 'text-night/70 hover:text-night hover:bg-night/5'
              }`}
            >
              <Icon size={16} strokeWidth={2.5} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="pointer-events-auto">
        <ProfileMenu onResetAccount={onResetAccount} />
      </div>
    </div>
  );
}
