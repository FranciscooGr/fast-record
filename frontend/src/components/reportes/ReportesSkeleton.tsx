/**
 * ReportesSkeleton — Carga de Reportes. No importa Recharts: también se usa
 * mientras se descarga la página.
 */

import Navbar from '../Navbar';
import PageHero from '../PageHero';

export function BalanceSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden="true">
      <div className="h-3 w-24 bg-night/15 rounded" />
      <div className="mt-2 h-14 w-56 max-w-full bg-night/15 rounded" />
      <div className="mt-3 h-4 w-44 bg-night/15 rounded" />
    </div>
  );
}

/** Contenido debajo del hero. */
export default function ReportesSkeleton() {
  return (
    <div role="status" aria-label="Cargando reportes" className="animate-pulse space-y-8 pt-8">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-night/5" />
            <div className="h-5 w-40 rounded bg-night/5" />
          </div>
          <div className="h-48 rounded bg-night/5" />
        </div>
      ))}
    </div>
  );
}

/** Pantalla completa, para el fallback de Suspense. */
export function ReportesPageSkeleton() {
  return (
    <div className="min-h-screen bg-surface font-sans pb-nav">
      <PageHero tone="volt">
        <h1 className="font-display text-5xl font-bold text-night tracking-tight leading-none mb-6">Reportes</h1>
        <div className="h-12 rounded-full border-2 border-night/20 animate-pulse" />
        <div className="mt-auto pt-6">
          <BalanceSkeleton />
        </div>
      </PageHero>
      <main className="max-w-xl mx-auto px-5">
        <ReportesSkeleton />
      </main>
      <Navbar />
    </div>
  );
}
