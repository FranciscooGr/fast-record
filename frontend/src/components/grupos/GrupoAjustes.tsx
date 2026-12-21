/**
 * GrupoAjustes — contenido del panel "Ajustes del grupo": renombrar,
 * cambiar moneda (solo sin gastos) y borrar el grupo entero.
 */

import { useState, type FormEvent } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import {
  MONEDAS,
  actualizarGrupo,
  eliminarGrupo,
  errorMessage,
  type GrupoDetalle,
  type Moneda,
} from '../../hooks/useGrupos';
import ConfirmDialog from './ConfirmDialog';
import { errorClass } from './styles';

interface GrupoAjustesProps {
  grupo: GrupoDetalle;
  onUpdated: (detalle: GrupoDetalle) => void;
  onDeleted: () => void;
}

const fieldClass =
  'w-full min-w-0 px-4 py-3 text-base rounded-2xl bg-white border-2 border-night/15 text-night placeholder:text-ink-faint focus:outline-none focus:border-cobalt';

export default function GrupoAjustes({ grupo, onUpdated, onDeleted }: GrupoAjustesProps) {
  const [nombre, setNombre] = useState(grupo.nombre);
  const [moneda, setMoneda] = useState<Moneda>(grupo.moneda);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const cambios: { nombre?: string; moneda?: Moneda } = {};
  if (nombre.trim() && nombre.trim() !== grupo.nombre) cambios.nombre = nombre.trim();
  if (moneda !== grupo.moneda) cambios.moneda = moneda;
  const hayCambios = Boolean(cambios.nombre || cambios.moneda);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!hayCambios) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      onUpdated(await actualizarGrupo(grupo.id, cambios));
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, 'No se pudo guardar.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await eliminarGrupo(grupo.id);
      setConfirmOpen(false);
      onDeleted();
    } catch (err) {
      setConfirmOpen(false);
      setError(errorMessage(err, 'No se pudo borrar el grupo.'));
    } finally {
      setDeleting(false);
    }
  };

  const n = grupo.gastos.length;

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-4">
        <label className="block">
          <span className="font-display text-[11px] font-bold uppercase tracking-wider text-ink-muted">Nombre</span>
          <input
            type="text"
            value={nombre}
            maxLength={100}
            onChange={(e) => {
              setNombre(e.target.value);
              setSaved(false);
            }}
            className={`${fieldClass} mt-1.5`}
          />
        </label>

        <div>
          <span className="font-display text-[11px] font-bold uppercase tracking-wider text-ink-muted">Moneda</span>
          <div role="radiogroup" aria-label="Moneda" className="mt-1.5 grid grid-cols-3 gap-2">
            {MONEDAS.map((m) => {
              const active = moneda === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!grupo.puede_cambiar_moneda}
                  onClick={() => {
                    setMoneda(m);
                    setSaved(false);
                  }}
                  className={`py-3 rounded-2xl border-2 font-display text-sm font-bold transition disabled:cursor-not-allowed ${
                    active
                      ? 'border-cobalt bg-cobalt text-white'
                      : 'border-night/15 bg-white text-night hover:border-night/40 disabled:opacity-40'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
          {!grupo.puede_cambiar_moneda && (
            <p className="mt-2 text-xs text-ink-muted">La moneda no se puede cambiar porque el grupo ya tiene gastos.</p>
          )}
        </div>

        <button
          type="submit"
          disabled={saving || !hayCambios}
          className="w-full py-3.5 rounded-full bg-night text-volt font-display text-sm font-bold uppercase tracking-wider transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving ? 'Guardando…' : saved ? 'Guardado ✓' : 'Guardar cambios'}
        </button>
        {error && (
          <p className={errorClass} role="alert">
            {error}
          </p>
        )}
      </form>

      {/* Zona de peligro */}
      <div className="rounded-3xl border-2 border-red-200 bg-red-50 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="text-red-600 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-display text-sm font-bold text-red-700">Eliminar grupo</p>
            <p className="text-xs text-red-700/80 mt-0.5">
              Borra el grupo entero con sus personas y {n} {n === 1 ? 'gasto' : 'gastos'}. No se puede deshacer.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 py-3 rounded-full bg-red-600 text-white font-display text-sm font-bold uppercase tracking-wider transition active:scale-[0.98] hover:bg-red-700"
        >
          <Trash2 size={16} /> Eliminar grupo
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={`Eliminar "${grupo.nombre}"`}
        message={
          n > 0
            ? `Se borrarán ${n} ${n === 1 ? 'gasto' : 'gastos'} y todas las personas. No se puede deshacer.`
            : 'Se borrará el grupo y sus personas. No se puede deshacer.'
        }
        confirmLabel="Eliminar"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
