/**
 * Navbar — Navegación global como barra flotante inferior (pill).
 *
 * Tres destinos: Inicio, Grupos y Reportes. Las acciones de cuenta
 * (cerrar sesión, resetear) viven en ProfileMenu.
 *
 * Las páginas que la usan deben dejar padding-bottom suficiente (clase pb-nav de index.css)
 * para que el contenido no quede tapado.
 */

import { Link, useLocation } from 'react-router-dom';
import { Home, BarChart3, Users } from 'lucide-react';

const NAV_LINKS = [
  { to: '/', label: 'Inicio', icon: Home, matchEnd: true },
  { to: '/grupos', label: 'Grupos', icon: Users, matchEnd: false },
  { to: '/reports', label: 'Reportes', icon: BarChart3, matchEnd: false },
] as const;

export default function Navbar() {
  const location = useLocation();

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 z-40 flex justify-center pointer-events-none"
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
    >
      <div className="pointer-events-auto grid grid-cols-3 gap-1 p-1.5 rounded-full bg-white border-2 border-night shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
        {NAV_LINKS.map(({ to, label, icon: Icon, matchEnd }) => {
          const isActive = matchEnd
            ? location.pathname === to
            : location.pathname.startsWith(to);

          return (
            <Link
              key={to}
              to={to}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center justify-center gap-1.5 w-[6.75rem] py-2.5 rounded-full font-display text-xs font-bold uppercase tracking-wider transition-colors active:scale-95 ${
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
      </div>
    </nav>
  );
}
