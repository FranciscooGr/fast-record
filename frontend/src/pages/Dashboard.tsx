import { useEffect, useState, useCallback, useRef } from 'react';
import useSWR from 'swr';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import Navbar from '../components/Navbar';
import ProfileMenu from '../components/ProfileMenu';
import PeriodSelector, { type Periodo } from '../components/PeriodSelector';
import QuickEntryInput from '../components/QuickEntryInput';
import { apiFetch, ApiError, WS_URL, swrFetcher } from '../lib/api';
import { getToken, logout } from '../lib/auth';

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
   Colores del gráfico de torta — tomados de tailwind.config.js
   ═══════════════════════════════════════════════════════════════ */
const CHART_COLORS = [
  '#1e6e1e', // chart-1 → Verde base
  '#1d4ed8', // chart-2 → Azul profundo
  '#b91c1c', // chart-3 → Rojo carmín
  '#b45309', // chart-4 → Naranja oscuro
  '#6d28d9', // chart-5 → Violeta profundo
  '#0f766e', // chart-6 → Verde azulado
  '#be185d', // chart-7 → Magenta
];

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
export default function Dashboard() {
  // ── Estados ──────────────────────────────────────────────────
  const [periodo, setPeriodo] = useState<Periodo>('month');
  const [fechaReferencia, setFechaReferencia] = useState<Date>(new Date());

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
    const now = new Date();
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
    setFechaReferencia(new Date());
  };

  const handleResetData = async () => {
    if (!window.confirm('¿ESTÁS SEGURO? Esta acción borrará todo tu historial financiero y no se puede deshacer.')) return;

    try {
      await apiFetch('/api/v1/movimientos/reset', { method: 'DELETE' });
      fetchDashboard();
    } catch {
      alert('No se pudo resetear la cuenta. Intentá de nuevo.');
    }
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
        <div className="text-red-600 bg-red-50 p-4 rounded-xl font-medium">{error}</div>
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

  const { saldo_historico_global, saldo_periodo, gastos_por_categoria, mayor_gasto_por_categoria, movimientos_recientes } = safeData;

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
    <div className="min-h-screen bg-surface font-sans pb-32">

      {/* ══════ HERO (volt): perfil · período · balance · carga ══════ */}
      <header
        className="bg-volt px-5 pb-8 rounded-b-[2rem]"
        style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top))' }}
      >
        <div className="max-w-xl mx-auto">
          <div className="flex justify-end mb-6">
            <ProfileMenu onResetAccount={handleResetData} />
          </div>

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
          <div className="mt-8 mb-8">
            <p className="font-display text-xs font-bold uppercase tracking-wider text-night/60 mb-1 flex items-center gap-2">
              Balance total
              {isValidating && (
                <span
                  className="w-3 h-3 border-2 border-night/20 border-t-night rounded-full animate-spin"
                  aria-label="Actualizando"
                />
              )}
            </p>
            <h1 className="font-display font-bold text-night tracking-tight leading-none flex items-start break-all">
              {balance.negative && <span className="text-5xl mr-1">-</span>}
              <span className="text-2xl mt-1.5 mr-0.5 text-night/50">$</span>
              <span className="text-6xl">{balance.digits}</span>
            </h1>
            <p className="mt-3 text-sm font-medium text-night/70">
              Saldo del período:{' '}
              <span className="font-bold text-night">{formatCurrency(saldo_periodo)}</span>
            </p>
          </div>

          {/* 3. Cargar gasto */}
          <QuickEntryInput onCreated={fetchDashboard} />
        </div>
      </header>

      <main className="max-w-xl mx-auto px-5">

        {/* ══════ 4. DISTRIBUCIÓN DE GASTOS ═════════════════════ */}
        <section className="pt-8 pb-8">
          <h2 className="font-display text-xl font-bold text-night">Distribución de gastos</h2>
          <p className="text-xs font-medium text-ink-muted mb-6">Por categoría en el período</p>

          {gastos_por_categoria.length > 0 ? (
            <>
              <div className="h-56 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={gastos_por_categoria}
                      cx="50%"
                      cy="50%"
                      innerRadius="68%"
                      outerRadius="95%"
                      paddingAngle={3}
                      stroke="none"
                      dataKey="value"
                      cornerRadius={4}
                    >
                      {gastos_por_categoria.map((_entry, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-display text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Gastado
                  </span>
                  <span className="font-display text-lg font-bold text-night tracking-tight">
                    {formatCurrency(gastos_por_categoria.reduce((acc, c) => acc + c.value, 0))}
                  </span>
                </div>
              </div>

              <ul className="mt-6 divide-y divide-night/10">
                {gastos_por_categoria.map((item, idx) => (
                  <li key={idx} className="flex items-center gap-3 py-3">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    <span className="flex-1 text-sm font-medium text-night">{item.name}</span>
                    <span className="text-sm font-bold text-night tabular-nums">
                      {formatCurrency(item.value)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-ink-muted py-6">No hay gastos en este período.</p>
          )}

          {/* Mayores gastos */}
          {mayor_gasto_por_categoria.length > 0 && (
            <div id="top-expenses" className="mt-8">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">
                Mayor gasto por categoría
              </h3>
              <ul className="divide-y divide-night/10">
                {mayor_gasto_por_categoria
                  .sort((a, b) => b.monto - a.monto)
                  .map((item) => {
                    const catIndex = gastos_por_categoria.findIndex((c) => c.name === item.categoria);
                    const catColor = catIndex !== -1 ? CHART_COLORS[catIndex % CHART_COLORS.length] : '#9aaa9a';
                    return (
                      <li key={item.categoria} className="flex items-center gap-3 py-3">
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: `${catColor}1A`, color: catColor }}
                        >
                          <ArrowDownRight size={16} strokeWidth={2.5} />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-night truncate">{item.categoria}</p>
                          <p className="text-xs text-ink-muted truncate">{item.nota}</p>
                        </div>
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
          <h2 className="font-display text-xl font-bold text-night mb-4">Actividad reciente</h2>
          <ul className="divide-y divide-night/10">
            {movimientos_recientes.map((tx) => (
              <li key={tx.id} className="grid grid-cols-[auto_1fr_auto] gap-x-3 items-center py-3">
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
                  <p className="text-sm font-semibold text-night line-clamp-1">{tx.name}</p>
                  <p className="text-xs text-ink-muted truncate">{tx.category} · {formatTimeAgo(tx.fecha)}</p>
                </div>
                <span className="text-sm font-bold whitespace-nowrap tabular-nums text-night">
                  {tx.tipo === 'INGRESO' ? '+' : '-'}{formatCurrency(Math.abs(tx.amount))}
                </span>
              </li>
            ))}
            {movimientos_recientes.length === 0 && (
              <li className="text-sm text-ink-muted py-4">No hay movimientos en este período.</li>
            )}
          </ul>
        </section>
      </main>

      <Navbar />
    </div>
  );
}
