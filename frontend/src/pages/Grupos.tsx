/**
 * Grupos — listado de grupos de gastos compartidos del usuario.
 */

import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Users } from 'lucide-react';
import Navbar from '../components/Navbar';
import ErrorState from '../components/ErrorState';
import ProfileMenu from '../components/ProfileMenu';
import NuevoGrupoForm from '../components/grupos/NuevoGrupoForm';
import { revalidarListado, useGrupos, errorMessage, type Grupo } from '../hooks/useGrupos';
import { formatMoney } from '../lib/money';

export default function Grupos() {
  const navigate = useNavigate();
  const { data, error, isLoading, mutate } = useGrupos();

  const handleCreated = (grupo: Grupo) => {
    void revalidarListado();
    navigate(`/grupos/${grupo.id}`);
  };

  return (
    <div className="min-h-screen bg-surface font-sans pb-nav">
      <header
        className="bg-cobalt px-5 pb-8 rounded-b-[2rem] relative overflow-hidden"
        style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top))' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 14px)' }}
        />
        <div className="relative max-w-xl mx-auto">
          <div className="flex justify-end mb-6">
            <ProfileMenu tone="light" />
          </div>
          <p className="font-display text-xs font-bold uppercase tracking-wider text-white/60 mb-1">
            Gastos compartidos
          </p>
          <h1 className="font-display text-5xl font-bold text-volt tracking-tight leading-none mb-6">
            Grupos
          </h1>
          <NuevoGrupoForm onCreated={handleCreated} />
        </div>
      </header>

      <main className="max-w-xl mx-auto px-5 pt-8">
        {isLoading && !data ? (
          <div className="flex justify-center py-10">
            <div className="w-10 h-10 border-4 border-night/10 border-t-night rounded-full animate-spin" />
          </div>
        ) : error && !data ? (
          <ErrorState message={errorMessage(error, 'No se pudieron cargar los grupos.')} onRetry={() => void mutate()} />
        ) : !data || data.length === 0 ? (
          <div className="text-center py-10">
            <div className="mx-auto w-14 h-14 rounded-full bg-cobalt text-white flex items-center justify-center mb-4">
              <Users size={26} strokeWidth={2.5} />
            </div>
            <h2 className="font-display text-xl font-bold text-night">Todavía no tenés grupos</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Creá uno arriba para dividir gastos de un viaje, una cena o la casa.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {data.map((g) => (
              <li key={g.id}>
                <Link
                  to={`/grupos/${g.id}`}
                  className="flex items-center gap-4 rounded-3xl bg-white border-2 border-night p-5 transition active:scale-[0.99] hover:border-cobalt"
                >
                  <span className="w-12 h-12 rounded-2xl bg-cobalt text-volt flex items-center justify-center font-display text-lg font-bold flex-shrink-0">
                    {g.nombre.trim().charAt(0).toUpperCase() || '?'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="font-display text-lg font-bold text-night truncate">{g.nombre}</h3>
                      {g.saldado && (
                        <span className="flex-shrink-0 rounded-full bg-volt px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-night">
                          Saldado
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-ink-muted">
                      {g.moneda} · {g.cantidad_miembros}{' '}
                      {g.cantidad_miembros === 1 ? 'miembro' : 'miembros'}
                    </p>
                  </div>
                  <span className="rounded-full bg-cobalt-soft px-3 py-1 font-display text-sm font-bold text-cobalt-deep whitespace-nowrap">
                    {formatMoney(g.total_gastado, g.moneda)}
                  </span>
                  <ChevronRight size={18} className="text-ink-faint flex-shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>

      <Navbar />
    </div>
  );
}
