/**
 * DashboardReports — Reportes financieros.
 *
 * Mismo sistema visual que Inicio: hero volt + contenido sobre fondo
 * limpio con separadores sutiles. Datos vía useReportsData (SWR).
 */

import { useState, useCallback, type ReactNode } from 'react';
import {
  TrendingUp,
  TrendingDown,
  PiggyBank,
  CalendarDays,
  BarChart3,
  Bug,
  ArrowUpRight,
  Activity,
  RotateCcw,
} from 'lucide-react';

import { useReportsData } from '../hooks/useReportsData';
import type { CategoriaGasto } from '../hooks/useReportsData';
import Navbar from '../components/Navbar';
import ErrorState from '../components/ErrorState';
import ProfileMenu from '../components/ProfileMenu';

/* ═══════════════════════════════════════════════════════════════
   Utility — format numbers as local currency
   ═══════════════════════════════════════════════════════════════ */
function formatCurrency(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

/* ═══════════════════════════════════════════════════════════════
   Building blocks
   ═══════════════════════════════════════════════════════════════ */
function ReportsHero({ children }: { children?: ReactNode }) {
  return (
    <header
      className="bg-volt px-5 pb-8 rounded-b-[2rem]"
      style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top))' }}
    >
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-display text-2xl font-bold text-night tracking-tight">Reportes</h1>
          <ProfileMenu />
        </div>
        {children}
      </div>
    </header>
  );
}

function IconDot({ children }: { children: ReactNode }) {
  return (
    <span className="w-9 h-9 rounded-full bg-volt text-night flex items-center justify-center flex-shrink-0">
      {children}
    </span>
  );
}

function SectionTitle({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <IconDot>{icon}</IconDot>
      <div>
        <h2 className="font-display text-xl font-bold text-night leading-tight">{title}</h2>
        {subtitle && <p className="text-xs font-medium text-ink-muted">{subtitle}</p>}
      </div>
    </div>
  );
}

function ReportsSkeleton() {
  return (
    <div className="min-h-screen bg-surface font-sans pb-nav">
      <ReportsHero>
        <div className="animate-pulse space-y-3">
          <div className="h-11 rounded-full border-2 border-night/20" />
          <div className="h-3 w-24 bg-night/15 rounded mt-8" />
          <div className="h-14 w-56 bg-night/15 rounded" />
        </div>
      </ReportsHero>
      <div className="max-w-xl mx-auto px-5 pt-8 space-y-6 animate-pulse">
        <div className="grid grid-cols-2 gap-6">
          <div className="h-16 bg-night/5 rounded" />
          <div className="h-16 bg-night/5 rounded" />
        </div>
        <div className="h-48 bg-night/5 rounded" />
      </div>
      <Navbar />
    </div>
  );
}

/* Barras de categorías: escala de intensidad sobre la paleta nueva */
const BAR_COLORS = ['bg-night', 'bg-night/60', 'bg-night/35'];

/* ═══════════════════════════════════════════════════════════════
   Component
   ═══════════════════════════════════════════════════════════════ */
export default function DashboardReports() {

  /* ── Date range state ───────────────────────────────────── */
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);

  const handleResetDates = useCallback(() => {
    setStartDate(null);
    setEndDate(null);
  }, []);

  const { reports, isLoading, isError } = useReportsData({
    startDate,
    endDate,
  });

  /* ── Loading ─────────────────────────────────────────────── */
  if (isLoading) return <ReportsSkeleton />;

  /* ── Error ───────────────────────────────────────────────── */
  if (isError || !reports) {
    return (
      <div className="min-h-screen bg-surface font-sans pb-nav">
        <ReportsHero />
        <div className="max-w-xl mx-auto px-5 pt-10">
          <ErrorState
            message="No se pudieron cargar los reportes. Revisá tu conexión e intentá de nuevo."
            onRetry={() => window.location.reload()}
          />
        </div>
        <Navbar />
      </div>
    );
  }

  /* ── Destructure ─────────────────────────────────────────── */
  const {
    balance_neto,
    tasa_ahorro,
    gasto_promedio_diario,
    top_categorias,
    gastos_hormiga,
    mayor_crecimiento,
  } = reports;

  /* ── Top categories analysis ─────────────────────────────── */
  const categorias = top_categorias.categorias;
  const maxCatTotal = categorias.length > 0
    ? Math.max(...categorias.map((c: CategoriaGasto) => c.total))
    : 0;

  /* ── Balance trend indicator ─────────────────────────────── */
  const balancePositive = balance_neto.balance >= 0;

  /* ═══════════════════════════════════════════════════════════
     Render
     ═══════════════════════════════════════════════════════════ */
  const totalGastos = categorias.reduce((sum: number, c: CategoriaGasto) => sum + c.total, 0);

  return (
    <div className="min-h-screen bg-surface font-sans pb-nav">

      {/* ══════ HERO: rango de fechas + balance neto ══════ */}
      <ReportsHero>
        <div className="flex items-center gap-2 rounded-full border-2 border-night px-4 py-2">
          <CalendarDays size={15} className="text-night flex-shrink-0" />
          <input
            id="input-start-date"
            type="date"
            value={startDate ?? ''}
            onChange={(e) => setStartDate(e.target.value || null)}
            className="bg-transparent text-base sm:text-xs font-bold text-night outline-none min-w-0 flex-1 cursor-pointer"
            aria-label="Fecha de inicio del informe"
          />
          <span className="text-xs text-night/50 select-none">—</span>
          <input
            id="input-end-date"
            type="date"
            value={endDate ?? ''}
            onChange={(e) => setEndDate(e.target.value || null)}
            className="bg-transparent text-base sm:text-xs font-bold text-night outline-none min-w-0 flex-1 cursor-pointer"
            aria-label="Fecha de fin del informe"
          />
        </div>

        <div className="flex items-center justify-between mt-3 min-h-[2rem]">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-night/60">
            {startDate || endDate ? 'Rango personalizado' : 'Últimos 30 días'}
          </span>
          {(startDate || endDate) && (
            <button
              id="btn-reset-dates"
              onClick={handleResetDates}
              className="inline-flex items-center gap-1.5 rounded-full bg-night text-volt px-3 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider active:scale-95 transition"
              aria-label="Restablecer fechas a últimos 30 días"
            >
              <RotateCcw size={12} strokeWidth={2.75} />
              Últimos 30 días
            </button>
          )}
        </div>

        {/* Balance neto */}
        <div className="mt-6">
          <p className="font-display text-xs font-bold uppercase tracking-wider text-night/60 mb-1 flex items-center gap-1.5">
            {balancePositive
              ? <TrendingUp size={14} strokeWidth={2.75} />
              : <TrendingDown size={14} strokeWidth={2.75} />}
            Balance neto
          </p>
          <p className={`font-display text-5xl font-bold tracking-tight leading-none ${balancePositive ? 'text-night' : 'text-red-600'}`}>
            {formatCurrency(balance_neto.balance)}
          </p>
          <div className="flex items-center gap-4 mt-3 text-sm font-bold text-night">
            <span>+{formatCurrency(balance_neto.ingresos_total)}</span>
            <span className="text-night/60">-{formatCurrency(balance_neto.egresos_total)}</span>
          </div>
        </div>
      </ReportsHero>

      <main className="max-w-xl mx-auto px-5">

        {/* ══════ KPIs ══════ */}
        <section id="kpi-cards" className="grid grid-cols-2 divide-x divide-night/10 py-8 border-b border-night/10">
          <div className="pr-4">
            <div className="flex items-center gap-2 mb-2">
              <IconDot><PiggyBank size={16} strokeWidth={2.5} /></IconDot>
            </div>
            <p className="font-display text-[11px] font-bold uppercase tracking-wider text-ink-muted">Tasa de ahorro</p>
            <p className="font-display text-3xl font-bold text-night tracking-tight">
              {tasa_ahorro.tasa_porcentaje.toFixed(1)}
              <span className="text-lg text-night/50 ml-0.5">%</span>
            </p>
            <p className="text-xs text-ink-muted mt-1">
              {tasa_ahorro.tasa_porcentaje >= 20
                ? '¡Buen ritmo de ahorro!'
                : tasa_ahorro.tasa_porcentaje > 0
                  ? 'Podés mejorar tu tasa de ahorro'
                  : 'Sin margen de ahorro en este período'}
            </p>
          </div>
          <div className="pl-4">
            <div className="flex items-center gap-2 mb-2">
              <IconDot><CalendarDays size={16} strokeWidth={2.5} /></IconDot>
            </div>
            <p className="font-display text-[11px] font-bold uppercase tracking-wider text-ink-muted">Gasto diario</p>
            <p className="font-display text-3xl font-bold text-night tracking-tight">
              {formatCurrency(gasto_promedio_diario.promedio)}
            </p>
            <p className="text-xs text-ink-muted mt-1">
              Promedio sobre {gasto_promedio_diario.dias_periodo} días
            </p>
          </div>
        </section>

        {/* ══════ ANÁLISIS DE GASTOS ══════ */}
        <section id="analysis-grid" className="py-8 border-b border-night/10">
          <SectionTitle
            icon={<BarChart3 size={18} strokeWidth={2.5} />}
            title="Análisis de gastos"
            subtitle="Top 3 categorías de gasto"
          />

          {categorias.length > 0 ? (
            <div className="space-y-5">
              {categorias.map((cat: CategoriaGasto, idx: number) => {
                const pct = maxCatTotal > 0 ? Math.round((cat.total / maxCatTotal) * 100) : 0;
                const share = totalGastos > 0 ? ((cat.total / totalGastos) * 100).toFixed(1) : '0.0';
                return (
                  <div key={cat.categoria}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-night text-volt flex items-center justify-center font-display text-[11px] font-bold">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-semibold text-night">{cat.categoria}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-ink-muted">{share}%</span>
                        <span className="text-sm font-bold text-night tabular-nums">{formatCurrency(cat.total)}</span>
                      </div>
                    </div>
                    <div className="h-2.5 rounded-full overflow-hidden bg-night/5">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ease-out ${BAR_COLORS[idx % BAR_COLORS.length]}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-6">
              <p className="text-sm font-semibold text-night">No hay suficientes datos</p>
              <p className="text-xs text-ink-muted mt-1">Registrá movimientos para ver el análisis</p>
            </div>
          )}
        </section>

        {/* ══════ MAYOR CRECIMIENTO ══════ */}
        <section className="py-8 border-b border-night/10">
          <p className="font-display text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">
            Mayor crecimiento
          </p>
          {mayor_crecimiento ? (
            <div className="flex items-center gap-3">
              <IconDot><ArrowUpRight size={18} strokeWidth={2.5} /></IconDot>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-night truncate">{mayor_crecimiento.categoria}</p>
                <p className="text-xs text-ink-muted mt-0.5">{mayor_crecimiento.tendencia}</p>
              </div>
              <span className="rounded-full bg-night text-volt px-3 py-1 font-display text-sm font-bold tabular-nums">
                +{mayor_crecimiento.porcentaje.toFixed(1)}%
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <IconDot><BarChart3 size={18} strokeWidth={2.5} /></IconDot>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-night">Sin datos comparativos</p>
                <p className="text-xs text-ink-muted mt-0.5">Se necesita un período anterior para comparar</p>
              </div>
            </div>
          )}
        </section>

        {/* ══════ GASTOS HORMIGA ══════ */}
        <section className="py-8 border-b border-night/10">
          <p className="font-display text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">
            Impacto gastos hormiga
          </p>
          <div className="flex items-center gap-3">
            <IconDot><Bug size={18} strokeWidth={2.5} /></IconDot>
            <div className="flex-1 min-w-0">
              <p className="font-display text-2xl font-bold text-night tracking-tight">
                {formatCurrency(gastos_hormiga.total)}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                {gastos_hormiga.cantidad} transacciones pequeñas (&lt;$5.000)
              </p>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-ink-muted">Impacto sobre ingresos</span>
              <span className="font-display text-sm font-bold text-night tabular-nums">
                {gastos_hormiga.porcentaje_impacto.toFixed(1)}%
              </span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden bg-night/5">
              <div
                className="h-full rounded-full bg-night transition-all duration-700 ease-out"
                style={{ width: `${Math.min(gastos_hormiga.porcentaje_impacto, 100)}%` }}
              />
            </div>
            <p className="text-xs text-ink-muted mt-2">
              {gastos_hormiga.porcentaje_impacto < 5
                ? 'Impacto bajo — ¡buen control!'
                : gastos_hormiga.porcentaje_impacto < 15
                  ? 'Impacto moderado — revisá tus pequeños gastos'
                  : 'Impacto alto — los gastos hormiga están afectando tu balance'}
            </p>
          </div>
        </section>

        {/* ══════ COMPARATIVAS Y TENDENCIAS ══════ */}
        <section id="trends-section" className="py-8">
          <SectionTitle
            icon={<Activity size={18} strokeWidth={2.5} />}
            title="Comparativas y tendencias"
            subtitle="Evolución mensual de tus finanzas"
          />
          <div className="rounded-2xl border-2 border-dashed border-night/15 py-10 flex flex-col items-center justify-center text-center">
            <BarChart3 size={28} className="text-night/30 mb-2" />
            <p className="text-sm font-semibold text-night">Gráfico en construcción</p>
            <p className="text-xs text-ink-muted mt-1">Próximamente: barras comparativas y variación mensual</p>
          </div>
        </section>
      </main>

      <Navbar />
    </div>
  );
}
