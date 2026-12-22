import { useEffect, useState, useCallback, useRef } from 'react';
import useSWR from 'swr';
import ErrorState from '../components/ErrorState';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import Navbar from '../components/Navbar';
import PageHero from '../components/PageHero';
import FitAmount from '../components/FitAmount';
import InstallSheet from '../components/InstallSheet';
import ConfirmDialog from '../components/grupos/ConfirmDialog';
import SwipeToDelete from '../components/SwipeToDelete';
import PeriodSelector, { type Periodo } from '../components/PeriodSelector';
import QuickEntryInput from '../components/QuickEntryInput';
import { apiFetch, ApiError, WS_URL, swrFetcher } from '../lib/api';
import { getToken, logout } from '../lib/auth';
import { hoyArDate } from '../lib/fechas';
import { dismissInstall, useInstall } from '../lib/install';

/* ═══════════════════════════════════════════════════════════════
   Types
   ═══════════════════════════════════════════════════════════════ */
interface Movement {
  id: number;
  name: string;
  category: string;
  fecha: string;
  amount: number;
  tipo: string;
}

interface CategoryExpense {
  name: string;
  value: number;
  color: string;
}

interface TopExpense {
  categoria: string;
  monto: number;
  nota: string;
}

interface DashboardData {
  saldo_historico_global: number;
  saldo_periodo: number;
  ingresos_totales: number;
  egresos_totales: number;
  movimientos_recientes: Movement[];
  gastos_por_categoria: CategoryExpense[];
  mayor_gasto_por_categoria: TopExpense[];
  periodo: { start_date: string; end_date: string };
}


/* ═══════════════════════════════════════════════════════════════
   Paleta de categorías — sistema volt/night (alternando claro/oscuro
   para que segmentos vecinos siempre contrasten)
   ═══════════════════════════════════════════════════════════════ */
const CATEGORY_COLORS = [
  '#3B37D4', // cobalt
  '#DFF52A', // volt
  '#FF6B4A', // coral
  '#141414', // night
  '#2EC4A6', // menta
  '#FF8FC7', // rosa
  '#F5A524', // ámbar
  '#8B7CF6', // lavanda
  '#6B6B6B', // gris
];
/** Texto legible sobre el color de la categoría (claro u oscuro según luminancia). */
const textOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#141414' : '#FFFFFF';
};
const catColor = (idx: number) => CATEGORY_COLORS[idx % CATEGORY_COLORS.length];

/* ═══════════════════════════════════════════════════════════════
   Date helpers
   ═══════════════════════════════════════════════════════════════ */
function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDateRange(periodo: Periodo, ref: Date): [string, string] {
  const year = ref.getFullYear();
  const month = ref.getMonth();

  switch (periodo) {
    case 'day':
      return [toISODate(ref), toISODate(ref)];
    case 'month': {
      const start = new Date(year, month, 1);
      const end = new Date(year, month + 1, 0);
      return [toISODate(start), toISODate(end)];
    }
    case 'year': {
      const start = new Date(year, 0, 1);
      const end = new Date(year, 11, 31);
      return [toISODate(start), toISODate(end)];
    }
    default: {
      const start = new Date(year, month, 1);
      const end = new Date(year, month + 1, 0);
      return [toISODate(start), toISODate(end)];
    }
  }
}

function shiftDate(ref: Date, periodo: Periodo, direction: -1 | 1): Date {
  const d = new Date(ref);
  switch (periodo) {
    case 'day':
      d.setDate(d.getDate() + direction);
      break;
    case 'month':
      d.setDate(1); // desde un 31, setMonth se saltearía los meses más cortos
      d.setMonth(d.getMonth() + direction);
      break;
    case 'year':
      d.setFullYear(d.getFullYear() + direction);
      break;
  }
  return d;
}

const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const MONTHS_SHORT_ES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

function getPeriodLabel(periodo: Periodo, ref: Date): string {
  switch (periodo) {
    case 'day':
      return `${ref.getDate()} ${MONTHS_SHORT_ES[ref.getMonth()]} ${ref.getFullYear()}`;
    case 'month':
      return `${MONTHS_ES[ref.getMonth()]} ${ref.getFullYear()}`;
    case 'year':
      return `${ref.getFullYear()}`;
  }
}

/* ═══════════════════════════════════════════════════════════════
   Component
   ═══════════════════════════════════════════════════════════════ */
/**
 * El texto rápido guarda notas automáticas tipo "Ingreso 190000.0 de Sueldo" o
 * "Gasto 5000.0 en Ropa", que repiten el monto. En ese caso mostramos la categoría.
 */
const AUTO_NOTA = /^(ingreso|gasto)\s+-?[\d.,]+(\s+(en|de)\s+.*)?$/i;
const tituloMovimiento = (tx: { name: string; category: string; tipo: string }) =>
  AUTO_NOTA.test(tx.name.trim()) ? tx.category || (tx.tipo === 'INGRESO' ? 'Ingreso' : 'Gasto') : tx.name;

export default function Dashboard() {
  // ── Estados ──────────────────────────────────────────────────
  const [periodo, setPeriodo] = useState<Periodo>('month');
  const [fechaReferencia, setFechaReferencia] = useState<Date>(hoyArDate);

  // ── Fetch dashboard data (SWR: cache entre navegaciones) ─────
  const [startDate, endDate] = getDateRange(periodo, fechaReferencia);
  const summaryKey = `/api/v1/dashboard/summary?start_date=${startDate}&end_date=${endDate}`;

  const { data, error: swrError, isLoading, isValidating, mutate } = useSWR<DashboardData>(
    summaryKey,
    swrFetcher<DashboardData>,
    {
      keepPreviousData: true, // al cambiar de período se mantiene lo anterior mientras carga
      revalidateOnFocus: false,
      dedupingInterval: 5000,
    }
  );

  const fetchDashboard = useCallback(() => {
    void mutate();
  }, [mutate]);

  const loading = isLoading && !data;
  const error =
    swrError && !(swrError instanceof ApiError && swrError.status === 401) && !data
      ? (swrError instanceof Error && swrError.message) || 'Ocurrió un error al cargar.'
      : null;

  // ── WebSocket: real-time updates from backend ───────────────
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) return;

    const ws = new WebSocket(
      `${WS_URL}/api/v1/dashboard/ws?token=${encodeURIComponent(token)}`
    );
    wsRef.current = ws;

    ws.onmessage = (event) => {
      if (event.data === 'update_dashboard') {
        fetchDashboard();
      }
    };

    ws.onclose = (event) => {
      if (event.code === 4401) logout();
    };

    ws.onerror = () => {
      // Non-critical
    };

    return () => {
      ws.onclose = null;
      ws.close();
      wsRef.current = null;
    };
  }, [fetchDashboard]);

  // ── Handlers ────────────────────────────────────────────────
  const isAtPresent = (() => {
    const now = hoyArDate();
    switch (periodo) {
      case 'day':
        return toISODate(fechaReferencia) >= toISODate(now);
      case 'month':
        return (
          fechaReferencia.getFullYear() >= now.getFullYear() &&
          fechaReferencia.getMonth() >= now.getMonth()
        );
      case 'year':
        return fechaReferencia.getFullYear() >= now.getFullYear();
    }
  })();

  const handlePrev = () => setFechaReferencia((prev) => shiftDate(prev, periodo, -1));
  const handleNext = () => {
    if (isAtPresent) return;
    setFechaReferencia((prev) => shiftDate(prev, periodo, 1));
  };

  const handlePeriodoChange = (p: Periodo) => {
    setPeriodo(p);
    setFechaReferencia(hoyArDate());
  };

  const { shouldOffer: offerInstall } = useInstall();
  const [confirmReset, setConfirmReset] = useState(false);
  // Borrado con "Deshacer": se oculta al instante y se borra en el servidor a los 4 s.
  const [ocultos, setOcultos] = useState<Set<number>>(new Set());
  const [pendiente, setPendiente] = useState<Movement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [accionError, setAccionError] = useState<string | null>(null);

  const handleResetData = async () => {
    setBorrando(true);
    setAccionError(null);
    try {
      await apiFetch('/api/v1/movimientos/reset', { method: 'DELETE' });
      fetchDashboard();
    } catch {
      setAccionError('No se pudo resetear el balance. Intentá de nuevo.');
    } finally {
      setBorrando(false);
      setConfirmReset(false);
    }
  };

  const confirmarBorrado = useCallback(
    async (tx: Movement) => {
      try {
        await apiFetch(`/api/v1/movimientos/${tx.id}`, { method: 'DELETE' });
        fetchDashboard();
      } catch {
        setOcultos((prev) => {
          const next = new Set(prev);
          next.delete(tx.id);
          return next;
        });
        setAccionError('No se pudo borrar el movimiento. Intentá de nuevo.');
      }
    },
    [fetchDashboard],
  );

  const handleSwipeDelete = (tx: Movement) => {
    setAccionError(null);
    // si había otro pendiente, se confirma ya
    if (timerRef.current !== null && pendiente) {
      window.clearTimeout(timerRef.current);
      void confirmarBorrado(pendiente);
    }
    setOcultos((prev) => new Set(prev).add(tx.id));
    setPendiente(tx);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setPendiente(null);
      void confirmarBorrado(tx);
    }, 4000);
  };

  const deshacerBorrado = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (pendiente) {
      const id = pendiente.id;
      setOcultos((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
    setPendiente(null);
  };




  // ── Formatting helpers ──────────────────────────────────────
  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(val);

  const formatTimeAgo = (fechaIso: string) => {
    const date = new Date(fechaIso);
    return date.toLocaleDateString('es-ES', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  /* ── Early returns ─────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center font-sans">
        <div className="w-10 h-10 border-4 border-night/10 border-t-night rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center font-sans p-6 text-center">
        <ErrorState message={error} onRetry={fetchDashboard} />
      </div>
    );
  }

  const safeData: DashboardData = data || {
    saldo_historico_global: 0,
    saldo_periodo: 0,
    ingresos_totales: 0,
    egresos_totales: 0,
    gastos_por_categoria: [],
    mayor_gasto_por_categoria: [],
    movimientos_recientes: [],
    periodo: { start_date: '', end_date: '' },
  };

  const { saldo_historico_global, ingresos_totales, egresos_totales, gastos_por_categoria, mayor_gasto_por_categoria, movimientos_recientes } = safeData;

  const formatParts = (val: number) => {
    const full = formatCurrency(val);
    const negative = val < 0;
    const digits = full.replace(/^-?\$/, '').replace(/^\$-?/, '');
    return { negative, digits };
  };
  const balance = formatParts(saldo_historico_global);

  /* ═══════════════════════════════════════════════════════════
     Render
     ═══════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen bg-surface font-sans pb-nav">

      {/* ══════ HERO (volt): período · balance · carga ══════ */}
      <PageHero tone="volt">
        {/* 1. Selector temporal unificado */}
        <PeriodSelector
          periodo={periodo}
          label={getPeriodLabel(periodo, fechaReferencia)}
          canGoNext={!isAtPresent}
          onPeriodoChange={handlePeriodoChange}
          onPrev={handlePrev}
          onNext={handleNext}
        />

        {/* 2. Balance */}
        <div className="my-auto py-6">
          <p className="font-display text-xs font-bold uppercase tracking-wider text-night/60 mb-1 flex items-center gap-2">
            Balance total
            {isValidating && (
              <span
                className="w-3 h-3 border-2 border-night/20 border-t-night rounded-full animate-spin"
                aria-label="Actualizando"
              />
            )}
          </p>
          <h1 className="text-night">
            <FitAmount text={`${balance.negative ? '-' : ''}$${balance.digits}`} maxRem={3.75}>
              {balance.negative && <span className="mr-[0.06em]">-</span>}
              <span className="text-[0.4em] mt-[0.25em] mr-[0.08em] text-night/50">$</span>
              <span>{balance.digits}</span>
            </FitAmount>
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 mt-3 text-sm font-bold text-night">
            <span>+{formatCurrency(ingresos_totales)}</span>
            <span className="text-night/60">-{formatCurrency(egresos_totales)}</span>
          </div>
        </div>

        {/* 3. Cargar gasto */}
        <QuickEntryInput onCreated={fetchDashboard} />
      </PageHero>

      <main className="max-w-xl mx-auto px-5">

        {/* ══════ 4. DISTRIBUCIÓN DE GASTOS ═════════════════════ */}
        <section className="pt-8 pb-8">
          <h2 className="font-display text-xl font-bold text-night">Distribución de gastos</h2>
          <p className="text-xs font-medium text-ink-muted mb-6">Por categoría en el período</p>

          {gastos_por_categoria.length > 0 ? (() => {
            const totalGastado = gastos_por_categoria.reduce((acc, c) => acc + c.value, 0);
            const ranked = gastos_por_categoria
              .map((c, idx) => ({ ...c, color: catColor(idx) }))
              .sort((x, y) => y.value - x.value);
            const maxValue = ranked[0]?.value ?? 0;
            return (
              <>
                {/* Total gastado */}
                <p className="font-display text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Total gastado
                </p>
                <p className="text-night mt-1">
                  <FitAmount text={formatCurrency(totalGastado)} maxRem={2.25} />
                </p>

                {/* Barra apilada: una pastilla dividida por categoría */}
                <div
                  className="mt-5 flex h-5 w-full overflow-hidden rounded-full border-2 border-night bg-white"
                  role="img"
                  aria-label="Distribución de gastos por categoría"
                >
                  {ranked.map((c) => (
                    <div
                      key={c.name}
                      className="h-full border-r-2 border-night last:border-r-0"
                      style={{
                        width: `${totalGastado > 0 ? (c.value / totalGastado) * 100 : 0}%`,
                        backgroundColor: c.color,
                      }}
                    />
                  ))}
                </div>

                {/* Ranking por categoría */}
                <ul className="mt-6 divide-y divide-night/10">
                  {ranked.map((c, i) => {
                    const share = totalGastado > 0 ? (c.value / totalGastado) * 100 : 0;
                    const barPct = maxValue > 0 ? (c.value / maxValue) * 100 : 0;
                    return (
                      <li key={c.name} className="py-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-6 h-6 rounded-full border-2 border-night flex items-center justify-center font-display text-[11px] font-bold flex-shrink-0"
                            style={{
                              backgroundColor: c.color,
                              color: textOn(c.color),
                            }}
                          >
                            {i + 1}
                          </span>
                          <span className="flex-1 min-w-0 text-sm font-semibold text-night truncate">{c.name}</span>
                          <span className="text-xs font-semibold text-ink-muted tabular-nums">{share.toFixed(1)}%</span>
                          <span className="text-sm font-bold text-night tabular-nums whitespace-nowrap">
                            {formatCurrency(c.value)}
                          </span>
                        </div>
                        <div className="mt-2 ml-9 h-1.5 rounded-full bg-night/5 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${barPct}%`, backgroundColor: c.color }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            );
          })() : (
            <p className="text-sm text-ink-muted py-6">No hay gastos en este período.</p>
          )}

          {/* Mayor gasto por categoría */}
          {mayor_gasto_por_categoria.length > 0 && (
            <div id="top-expenses" className="mt-8">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">
                Mayor gasto por categoría
              </h3>
              <ul className="divide-y divide-night/10">
                {[...mayor_gasto_por_categoria]
                  .sort((x, y) => y.monto - x.monto)
                  .map((item) => {
                    const i = gastos_por_categoria.findIndex((c) => c.name === item.categoria);
                    const color = i >= 0 ? catColor(i) : '#6B6B6B';
                    return (
                      <li key={item.categoria} className="flex items-center gap-3 py-3">
                        <span
                          className="w-8 h-8 rounded-full border-2 border-night flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: color, color: textOn(color) }}
                        >
                          <ArrowUpRight size={16} strokeWidth={2.5} />
                        </span>
                        <p className="flex-1 min-w-0 text-sm font-semibold text-night truncate">{item.categoria}</p>
                        <span className="text-sm font-bold text-night tabular-nums whitespace-nowrap">
                          {formatCurrency(item.monto)}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          )}
        </section>

        {/* ══════ ACTIVIDAD RECIENTE ════════════════════════════ */}
        <section className="pt-8 border-t border-night/10">
          <h2 className="font-display text-xl font-bold text-night mb-1">Actividad reciente</h2>
          <p className="text-xs text-ink-muted mb-4">Deslizá un movimiento a la izquierda para borrarlo.</p>
          {accionError && (
            <p role="alert" className="mb-3 rounded-2xl border-2 border-night bg-[#FFE4DE] px-4 py-3 text-sm font-semibold text-night">
              {accionError}
            </p>
          )}
          <ul className="divide-y divide-night/10">
            {movimientos_recientes.filter((tx) => !ocultos.has(tx.id)).map((tx) => (
              <li key={tx.id}>
               <SwipeToDelete onDelete={() => handleSwipeDelete(tx)}>
               <div className="grid grid-cols-[auto_1fr_auto] gap-x-3 items-center py-3">
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center ${
                    tx.tipo === 'INGRESO' ? 'bg-volt text-night' : 'bg-night/5 text-night'
                  }`}
                >
                  {tx.tipo === 'INGRESO'
                    ? <ArrowDownRight size={16} strokeWidth={2.5} />
                    : <ArrowUpRight size={16} strokeWidth={2.5} />}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-night line-clamp-1">{tituloMovimiento(tx)}</p>
                  <p className="text-xs text-ink-muted truncate">
                    {AUTO_NOTA.test(tx.name.trim()) ? (tx.tipo === 'INGRESO' ? 'Ingreso' : 'Gasto') : tx.category} ·{' '}
                    {formatTimeAgo(tx.fecha)}
                  </p>
                </div>
                <span className="text-sm font-bold whitespace-nowrap tabular-nums text-night">
                  {tx.tipo === 'INGRESO' ? '+' : '-'}{formatCurrency(Math.abs(tx.amount))}
                </span>
               </div>
               </SwipeToDelete>
              </li>
            ))}
            {movimientos_recientes.length === 0 && (
              <li className="text-sm text-ink-muted py-4">No hay movimientos en este período.</li>
            )}
          </ul>
        </section>
      </main>

      {pendiente && (
        <div
          role="status"
          className="fixed inset-x-0 z-50 flex justify-center px-5 pointer-events-none"
          style={{ bottom: 'calc(5.75rem + env(safe-area-inset-bottom))' }}
        >
          <div className="pointer-events-auto w-full max-w-sm flex items-center gap-3 rounded-full bg-night text-white pl-5 pr-2 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.25)]">
            <p className="flex-1 min-w-0 text-sm font-medium truncate">Borraste "{tituloMovimiento(pendiente)}"</p>
            <button
              type="button"
              onClick={deshacerBorrado}
              className="rounded-full bg-volt text-night px-4 py-2 font-display text-xs font-bold uppercase tracking-wider active:scale-95"
            >
              Deshacer
            </button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmReset}
        title="Resetear balance"
        message="Se borrarán todos tus movimientos y el balance vuelve a $0. Los grupos no se tocan. No se puede deshacer."
        confirmLabel="Resetear"
        busy={borrando}
        onConfirm={handleResetData}
        onCancel={() => setConfirmReset(false)}
      />

      <InstallSheet open={offerInstall} onClose={dismissInstall} />

      <Navbar onResetAccount={() => setConfirmReset(true)} />
    </div>
  );
}
