/**
 * GrupoDetalle — vista del grupo organizada en pestañas (Saldar · Gastos ·
 * Personas · Historial) con hero cobalt para diferenciar la sección de Grupos.
 * Todos los números vienen del backend (sin cálculo acá).
 */

import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CheckCheck, PartyPopper, Plus, Settings2, Trash2, UserPlus } from 'lucide-react';
import Navbar from '../components/Navbar';
import ErrorState from '../components/ErrorState';
import Avatar from '../components/grupos/Avatar';
import Sheet from '../components/grupos/Sheet';
import GrupoAjustes from '../components/grupos/GrupoAjustes';
import MiembroForm from '../components/grupos/MiembroForm';
import GastoForm from '../components/grupos/GastoForm';
import PagoForm from '../components/grupos/PagoForm';
import ConfirmDialog from '../components/grupos/ConfirmDialog';
import { errorClass } from '../components/grupos/styles';
import {
  eliminarGasto,
  eliminarPago,
  errorMessage,
  quitarMiembro,
  revalidarListado,
  setParticipacion,
  useGrupo,
  type GrupoDetalle as Detalle,
  type HistorialItem,
  type Transferencia,
} from '../hooks/useGrupos';
import { ApiError } from '../lib/api';
import { formatMoney } from '../lib/money';

type Tab = 'saldar' | 'gastos' | 'personas' | 'historial';
type SheetKind = 'gasto' | 'miembro' | 'ajustes' | null;

const TABS: { key: Tab; label: string }[] = [
  { key: 'saldar', label: 'Saldar' },
  { key: 'gastos', label: 'Gastos' },
  { key: 'personas', label: 'Personas' },
  { key: 'historial', label: 'Historial' },
];

export default function GrupoDetalle() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: grupo, error, isLoading, mutate } = useGrupo(id);
  const [tab, setTab] = useState<Tab>('saldar');
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pagoSheet, setPagoSheet] = useState<Transferencia | null>(null);
  const [pagoABorrar, setPagoABorrar] = useState<HistorialItem | null>(null);

  const closeSheet = useCallback(() => setSheet(null), []);
  const closePagoSheet = useCallback(() => setPagoSheet(null), []);

  const onUpdated = (detalle: Detalle) => {
    void mutate(detalle, { revalidate: false });
    void revalidarListado();
  };

  const onUpdatedAndClose = (detalle: Detalle) => {
    onUpdated(detalle);
    setSheet(null);
    setPagoSheet(null);
  };

  const onDeleted = () => {
    void revalidarListado();
    navigate('/grupos', { replace: true });
  };

  const run = async (key: string, fn: () => Promise<Detalle>, fallback: string) => {
    setBusy(key);
    setActionError(null);
    try {
      onUpdated(await fn());
    } catch (err) {
      setActionError(errorMessage(err, fallback));
    } finally {
      setBusy(null);
    }
  };

  /** Marca/desmarca al instante (optimista) y confirma con el backend. */
  const toggleParticipacion = async (gastoId: number, miembroId: number, participa: boolean) => {
    if (!grupo) return;
    const previo = grupo;
    const optimista: Detalle = {
      ...grupo,
      gastos: grupo.gastos.map((g) =>
        g.id !== gastoId
          ? g
          : {
              ...g,
              participantes_ids: participa
                ? [...g.participantes_ids, miembroId]
                : g.participantes_ids.filter((x) => x !== miembroId),
            },
      ),
    };
    setActionError(null);
    void mutate(optimista, { revalidate: false });
    try {
      const real = await setParticipacion(grupo.id, gastoId, miembroId, participa);
      void mutate(real, { revalidate: false });
      void revalidarListado();
    } catch (err) {
      void mutate(previo, { revalidate: false });
      setActionError(errorMessage(err, 'No se pudo actualizar la participación.'));
    }
  };

  if (isLoading && !grupo) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center font-sans">
        <div className="w-10 h-10 border-4 border-cobalt/15 border-t-cobalt rounded-full animate-spin" />
      </div>
    );
  }

  if (!grupo) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-4 font-sans p-6 text-center">
        <ErrorState
          title={notFound ? 'Grupo no encontrado' : 'Algo salió mal'}
          message={notFound ? 'Puede que se haya borrado o que no sea tuyo.' : errorMessage(error, 'No se pudo cargar el grupo.')}
          onRetry={notFound ? undefined : () => void mutate()}
        />
        <Link to="/grupos" className="font-display text-sm font-bold uppercase tracking-wider text-cobalt underline">
          Volver a grupos
        </Link>
        <Navbar />
      </div>
    );
  }

  const fmt = (v: number) => formatMoney(v, grupo.moneda);
  const indexPorId = new Map(grupo.miembros.map((m, i) => [m.id, i]));
  const nombrePorId = new Map(grupo.miembros.map((m) => [m.id, m.nombre]));
  const idx = (miembroId: number) => indexPorId.get(miembroId) ?? 0;
  const { resumen } = grupo;
  const tieneGastos = grupo.gastos.length > 0;
  const historialPorFecha = grupo.historial.reduce<{ fecha: string; items: HistorialItem[] }[]>((acc, it) => {
    const ultimo = acc[acc.length - 1];
    if (ultimo && ultimo.fecha === it.fecha) ultimo.items.push(it);
    else acc.push({ fecha: it.fecha, items: [it] });
    return acc;
  }, []);
  const fechaLarga = (f: string) =>
    new Date(`${f}T00:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  const confirmarBorrarPago = () => {
    if (!pagoABorrar) return;
    const pago = pagoABorrar;
    setPagoABorrar(null);
    void run(`p-${pago.id}`, () => eliminarPago(grupo.id, pago.id), 'No se pudo borrar el pago.');
  };
  const maxAbsBalance = Math.max(1, ...resumen.miembros.map((m) => Math.abs(m.balance)));

  return (
    <div className="min-h-screen bg-surface font-sans pb-nav-fab">
      {/* ══════ HERO COBALT ══════ */}
      <header
        className="bg-cobalt text-white px-5 pb-6 rounded-b-[2rem] relative overflow-hidden"
        style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top))' }}
      >
        {/* tramado sutil estilo grabado */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 14px)' }}
        />
        <div className="relative max-w-xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <Link
              to="/grupos"
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-white/30 px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:border-white"
            >
              <ArrowLeft size={14} strokeWidth={2.75} /> Grupos
            </Link>
            <button
              type="button"
              onClick={() => setSheet('ajustes')}
              aria-label="Ajustes del grupo"
              className="w-11 h-11 rounded-full border-2 border-white/30 flex items-center justify-center hover:border-white active:scale-95 transition"
            >
              <Settings2 size={18} strokeWidth={2.5} />
            </button>
          </div>

          <h1 className="font-display text-4xl font-bold tracking-tight leading-tight break-words">{grupo.nombre}</h1>

          <div className="mt-5 flex items-end justify-between gap-4">
            <div>
              <p className="font-display text-[11px] font-bold uppercase tracking-wider text-white/60">Total gastado</p>
              <p className="font-display text-4xl font-bold text-volt leading-none mt-1">{fmt(resumen.total_gastado)}</p>
            </div>
            <span className="rounded-full bg-volt text-night px-3 py-1 font-display text-xs font-bold">{grupo.moneda}</span>
          </div>

          {/* Integrantes */}
          <div className="mt-5 flex items-center gap-3">
            <div className="flex -space-x-2">
              {grupo.miembros.slice(0, 6).map((m, i) => (
                <Avatar key={m.id} nombre={m.nombre} index={i} size="sm" className="ring-2 ring-cobalt" />
              ))}
            </div>
            <span className="text-sm font-medium text-white/80">
              {grupo.miembros.length} {grupo.miembros.length === 1 ? 'persona' : 'personas'}
            </span>
          </div>

          {/* Pestañas */}
          <div role="tablist" className="mt-6 grid grid-cols-4 rounded-full bg-cobalt-deep/60 p-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`py-2.5 rounded-full font-display text-[11px] font-bold uppercase tracking-wide transition-colors ${
                  tab === t.key ? 'bg-volt text-night' : 'text-white/75 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-5 pt-7">
        {actionError && (
          <p className={`${errorClass} mb-4`} role="alert">
            {actionError}
          </p>
        )}

        {/* ══════ SALDAR ══════ */}
        {tab === 'saldar' && (
          <div className="space-y-8">
            <section>
              <h2 className="font-display text-xl font-bold text-night mb-4">Quién le paga a quién</h2>
              {resumen.transferencias.length === 0 ? (
                <div className="rounded-3xl bg-cobalt-soft px-5 py-8 text-center">
                  <PartyPopper size={28} className="mx-auto text-cobalt mb-2" />
                  <p className="font-display text-lg font-bold text-cobalt-deep">
                    {tieneGastos ? 'Grupo saldado' : 'Están todos a mano'}
                  </p>
                  <p className="text-sm text-cobalt-deep/70 mt-1">
                    {tieneGastos
                      ? 'No quedan pagos pendientes. Mirá el detalle en Historial.'
                      : 'Cuando carguen gastos, acá aparece cómo saldar.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {resumen.transferencias.map((t, i) => (
                    <li key={i} className="rounded-3xl bg-white border-2 border-night p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Avatar nombre={t.de} index={idx(t.de_id)} />
                          <ArrowRight size={18} strokeWidth={2.75} className="text-cobalt flex-shrink-0" />
                          <Avatar nombre={t.para} index={idx(t.para_id)} />
                          <p className="ml-1 text-sm text-night min-w-0">
                            <span className="font-bold">{t.de}</span>
                            <span className="text-ink-muted"> le paga a </span>
                            <span className="font-bold">{t.para}</span>
                          </p>
                        </div>
                        <span className="rounded-full bg-volt px-3 py-1.5 font-display text-sm font-bold text-night whitespace-nowrap">
                          {fmt(t.monto)}
                        </span>
                      </div>
                      <div className="mt-3 pt-3 border-t border-night/10 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setPagoSheet(t)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-night px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-volt active:scale-95 transition"
                        >
                          <CheckCheck size={14} strokeWidth={2.75} /> Marcar como pagado
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {resumen.miembros.length > 0 && (
              <section>
                <h2 className="font-display text-xl font-bold text-night mb-4">Balance de cada uno</h2>
                {(
                  [
                    { titulo: 'Reciben', lista: resumen.miembros.filter((m) => m.balance > 0) },
                    { titulo: 'Pagan', lista: resumen.miembros.filter((m) => m.balance < 0) },
                    { titulo: 'A mano', lista: resumen.miembros.filter((m) => m.balance === 0) },
                  ] as const
                )
                  .filter((grupoBal) => grupoBal.lista.length > 0)
                  .map(({ titulo, lista }) => (
                    <div key={titulo} className="mb-6 last:mb-0">
                      <p className="font-display text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                        {titulo}
                      </p>
                      <ul className="space-y-2">
                        {[...lista]
                          .sort((x, y) => Math.abs(y.balance) - Math.abs(x.balance))
                          .map((m) => {
                            const positive = m.balance > 0;
                            const pct = Math.max(8, (Math.abs(m.balance) / maxAbsBalance) * 100);
                            return (
                              <li
                                key={m.miembro_id}
                                className="relative overflow-hidden rounded-2xl border-2 border-night bg-white"
                              >
                                {/* relleno proporcional: la fila misma es la barra */}
                                <div
                                  aria-hidden="true"
                                  className={`absolute inset-y-0 left-0 ${positive ? 'bg-cobalt-soft' : m.balance < 0 ? 'bg-night/[0.07]' : ''}`}
                                  style={{ width: m.balance === 0 ? 0 : `${pct}%` }}
                                />
                                <div className="relative flex items-center gap-3 px-3 py-3">
                                  <Avatar nombre={m.nombre} index={idx(m.miembro_id)} />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-night truncate">{m.nombre}</p>
                                    <p className="text-[11px] text-ink-muted">
                                      Pagó {fmt(m.pagado)} · le toca {fmt(m.parte)}
                                      {m.pagos_hechos !== 0 && <> · dio {fmt(m.pagos_hechos)}</>}
                                      {m.pagos_recibidos !== 0 && <> · recibió {fmt(m.pagos_recibidos)}</>}
                                    </p>
                                  </div>
                                  <span
                                    className={`rounded-full px-3 py-1.5 font-display text-sm font-bold tabular-nums whitespace-nowrap ${
                                      positive ? 'bg-cobalt text-white' : m.balance < 0 ? 'bg-night text-volt' : 'bg-night/5 text-night'
                                    }`}
                                  >
                                    {positive ? '+' : m.balance < 0 ? '−' : ''}
                                    {fmt(Math.abs(m.balance))}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  ))}
              </section>
            )}
          </div>
        )}

        {/* ══════ GASTOS ══════ */}
        {tab === 'gastos' && (
          <section>
            <div className="flex items-baseline justify-between mb-1">
              <h2 className="font-display text-xl font-bold text-night">Gastos</h2>
              <span className="text-xs font-semibold text-ink-muted">{grupo.gastos.length} cargados</span>
            </div>
            <p className="text-xs text-ink-muted mb-4">Tocá a cada persona para marcar si participó del gasto.</p>

            {grupo.gastos.length === 0 ? (
              <p className="rounded-3xl bg-cobalt-soft px-5 py-8 text-center text-sm font-medium text-cobalt-deep">
                Todavía no hay gastos. Cargá el primero con el botón de abajo.
              </p>
            ) : (
              <ul className="space-y-4">
                {grupo.gastos.map((g) => {
                  const porPersona = g.participantes_ids.length > 0 ? g.monto / g.participantes_ids.length : 0;
                  return (
                    <li key={g.id} className="rounded-3xl bg-white border-2 border-night p-5">
                      <div className="flex items-start gap-3">
                        <Avatar nombre={nombrePorId.get(g.pagador_id) ?? '?'} index={idx(g.pagador_id)} size="lg" />
                        <div className="flex-1 min-w-0">
                          <p className="font-display text-lg font-bold text-night leading-tight truncate">{g.descripcion}</p>
                          <p className="text-xs text-ink-muted mt-0.5">
                            Pagó <span className="font-semibold text-night">{nombrePorId.get(g.pagador_id) ?? '—'}</span> ·{' '}
                            {new Date(`${g.fecha}T00:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-lg font-bold text-night whitespace-nowrap">{fmt(g.monto)}</p>
                          <p className="text-[11px] text-ink-muted whitespace-nowrap">≈ {fmt(porPersona)} c/u</p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {grupo.miembros.map((m, i) => {
                          const participa = g.participantes_ids.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              aria-pressed={participa}
                              onClick={() => void toggleParticipacion(g.id, m.id, !participa)}
                              className={`inline-flex items-center gap-2 rounded-full pl-1 pr-3 py-1 border-2 transition active:scale-95 ${
                                participa
                                  ? 'border-cobalt bg-cobalt text-white'
                                  : 'border-night/15 bg-white text-ink-muted line-through decoration-night/30'
                              }`}
                            >
                              <Avatar nombre={m.nombre} index={i} size="sm" className={participa ? '' : 'opacity-40'} />
                              <span className="text-sm font-semibold">{m.nombre}</span>
                              {participa && <Check size={14} strokeWidth={3} />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-4 pt-3 border-t border-night/10 flex justify-end">
                        <button
                          type="button"
                          disabled={busy === `g-${g.id}`}
                          onClick={() => run(`g-${g.id}`, () => eliminarGasto(grupo.id, g.id), 'No se pudo borrar el gasto.')}
                          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-ink-muted hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Trash2 size={14} /> Borrar gasto
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* ══════ HISTORIAL ══════ */}
        {tab === 'historial' && (
          <section>
            <h2 className="font-display text-xl font-bold text-night mb-4">Historial</h2>
            {grupo.historial.length === 0 ? (
              <p className="rounded-3xl bg-cobalt-soft px-5 py-8 text-center text-sm font-medium text-cobalt-deep">
                Todavía no pasó nada. Los gastos y pagos van a aparecer acá.
              </p>
            ) : (
              <div className="space-y-6">
                {historialPorFecha.map(({ fecha, items }) => (
                  <div key={fecha}>
                    <p className="font-display text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                      {fechaLarga(fecha)}
                    </p>
                    <ul className="space-y-2 border-l-2 border-cobalt/20 pl-4">
                      {items.map((it) => {
                        if (it.tipo === 'gasto') {
                          const pagador = nombrePorId.get(it.pagador_id ?? -1) ?? '—';
                          return (
                            <li key={`g-${it.id}`} className="flex items-center gap-3 rounded-2xl bg-white border-2 border-night/10 px-3 py-3">
                              <Avatar nombre={pagador} index={idx(it.pagador_id ?? -1)} size="sm" />
                              <p className="flex-1 min-w-0 text-sm text-night">
                                <span className="font-bold">{pagador}</span>
                                <span className="text-ink-muted"> pagó </span>
                                <span className="font-semibold">{it.descripcion}</span>
                              </p>
                              <span className="font-display text-sm font-bold text-night whitespace-nowrap tabular-nums">{fmt(it.monto)}</span>
                            </li>
                          );
                        }
                        const de = nombrePorId.get(it.de_id ?? -1) ?? '—';
                        const para = nombrePorId.get(it.para_id ?? -1) ?? '—';
                        return (
                          <li key={`p-${it.id}`} className="flex items-center gap-3 rounded-2xl bg-cobalt-soft px-3 py-3">
                            <Avatar nombre={de} index={idx(it.de_id ?? -1)} size="sm" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-cobalt-deep">
                                <span className="font-bold">{de}</span> le pagó{' '}
                                <span className="font-bold">{fmt(it.monto)}</span> a <span className="font-bold">{para}</span>
                              </p>
                              {it.nota && <p className="text-xs text-cobalt-deep/70 truncate">{it.nota}</p>}
                            </div>
                            <button
                              type="button"
                              disabled={busy === `p-${it.id}`}
                              onClick={() => setPagoABorrar(it)}
                              aria-label="Borrar pago"
                              className="w-9 h-9 rounded-full flex items-center justify-center text-cobalt-deep/60 hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                            >
                              <Trash2 size={16} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ══════ PERSONAS ══════ */}
        {tab === 'personas' && (
          <section>
            <h2 className="font-display text-xl font-bold text-night mb-4">Personas</h2>
            {resumen.miembros.length === 0 ? (
              <p className="rounded-3xl bg-cobalt-soft px-5 py-8 text-center text-sm font-medium text-cobalt-deep">
                Agregá a las personas del grupo con el botón de abajo.
              </p>
            ) : (
              <ul className="space-y-4">
                {resumen.miembros.map((m) => {
                  const positive = m.balance >= 0;
                  return (
                    <li key={m.miembro_id} className="rounded-3xl bg-white border-2 border-night p-5">
                      <div className="flex items-center gap-3">
                        <Avatar nombre={m.nombre} index={idx(m.miembro_id)} size="lg" />
                        <p className="flex-1 min-w-0 font-display text-lg font-bold text-night truncate">{m.nombre}</p>
                        <button
                          type="button"
                          disabled={busy === `m-${m.miembro_id}`}
                          onClick={() =>
                            run(`m-${m.miembro_id}`, () => quitarMiembro(grupo.id, m.miembro_id), 'No se pudo quitar a la persona.')
                          }
                          aria-label={`Quitar a ${m.nombre}`}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2">
                        <div className="rounded-2xl bg-surface px-3 py-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Pagó</p>
                          <p className="font-display text-sm font-bold text-night tabular-nums">{fmt(m.pagado)}</p>
                        </div>
                        <div className="rounded-2xl bg-surface px-3 py-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Le toca</p>
                          <p className="font-display text-sm font-bold text-night tabular-nums">{fmt(m.parte)}</p>
                        </div>
                        <div className={`rounded-2xl px-3 py-2.5 ${positive ? 'bg-cobalt text-white' : 'bg-night text-volt'}`}>
                          <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">{positive ? 'Le deben' : 'Debe'}</p>
                          <p className="font-display text-sm font-bold tabular-nums">{fmt(Math.abs(m.balance))}</p>
                        </div>
                      </div>

                      {m.items.length > 0 && (
                        <ul className="mt-4 flex flex-wrap gap-2">
                          {m.items.map((it) => (
                            <li key={it.gasto_id} className="rounded-full bg-cobalt-soft px-3 py-1 text-xs font-semibold text-cobalt-deep">
                              {it.descripcion} · {fmt(it.monto)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </main>

      {/* ══════ ACCIÓN FLOTANTE ══════ */}
      <div
        className="fixed inset-x-0 z-30 flex justify-center pointer-events-none"
        style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
      >
        {tab === 'personas' ? (
          <button
            type="button"
            onClick={() => setSheet('miembro')}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-cobalt text-white px-6 py-3.5 font-display text-sm font-bold uppercase tracking-wider shadow-[0_10px_30px_rgba(59,55,212,0.4)] active:scale-95 transition"
          >
            <UserPlus size={18} strokeWidth={2.5} /> Agregar persona
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSheet(grupo.miembros.length === 0 ? 'miembro' : 'gasto')}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-cobalt text-white px-6 py-3.5 font-display text-sm font-bold uppercase tracking-wider shadow-[0_10px_30px_rgba(59,55,212,0.4)] active:scale-95 transition"
          >
            <Plus size={18} strokeWidth={2.75} /> {grupo.miembros.length === 0 ? 'Agregar persona' : 'Cargar gasto'}
          </button>
        )}
      </div>

      <Sheet open={sheet === 'gasto'} title="Cargar gasto" onClose={closeSheet}>
        <GastoForm grupo={grupo} onUpdated={onUpdatedAndClose} />
      </Sheet>
      <Sheet open={pagoSheet !== null} title="Registrar pago" onClose={closePagoSheet}>
        {pagoSheet && (
          <PagoForm
            key={`${pagoSheet.de_id}-${pagoSheet.para_id}-${pagoSheet.monto}`}
            grupo={grupo}
            transferencia={pagoSheet}
            onUpdated={onUpdatedAndClose}
          />
        )}
      </Sheet>
      <ConfirmDialog
        open={pagoABorrar !== null}
        title="Borrar pago"
        message="El pago se elimina y los saldos se recalculan."
        confirmLabel="Borrar"
        onConfirm={confirmarBorrarPago}
        onCancel={() => setPagoABorrar(null)}
      />
      <Sheet open={sheet === 'miembro'} title="Agregar persona" onClose={closeSheet}>
        <MiembroForm grupoId={grupo.id} onUpdated={onUpdatedAndClose} />
      </Sheet>
      <Sheet open={sheet === 'ajustes'} title="Ajustes del grupo" onClose={closeSheet}>
        <GrupoAjustes
          key={`${grupo.nombre}-${grupo.moneda}`}
          grupo={grupo}
          onUpdated={onUpdated}
          onDeleted={onDeleted}
        />
      </Sheet>

      <Navbar />
    </div>
  );
}
