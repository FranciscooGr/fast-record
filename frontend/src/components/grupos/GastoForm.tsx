import { useState, type FormEvent } from 'react';
import { crearGasto, errorMessage, type GrupoDetalle } from '../../hooks/useGrupos';
import { buttonClass, cardClass, errorClass, inputClass } from './styles';

interface GastoFormProps {
  grupo: GrupoDetalle;
  onUpdated: (detalle: GrupoDetalle) => void;
}

export default function GastoForm({ grupo, onUpdated }: GastoFormProps) {
  const [pagadorId, setPagadorId] = useState<string>('');
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sinMiembros = grupo.miembros.length === 0;
  const pagador = pagadorId || (grupo.miembros[0] ? String(grupo.miembros[0].id) : '');
  const montoNormalizado = monto.replace(',', '.').trim();
  const montoValido = /^\d+(\.\d{1,2})?$/.test(montoNormalizado) && Number(montoNormalizado) > 0;
  const canSubmit = !sinMiembros && !!pagador && montoValido && !!descripcion.trim() && !sending;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    setError(null);
    try {
      const detalle = await crearGasto(grupo.id, {
        pagador_id: Number(pagador),
        monto: montoNormalizado,
        descripcion: descripcion.trim(),
        ...(fecha ? { fecha } : {}),
      });
      onUpdated(detalle);
      setMonto('');
      setDescripcion('');
      setFecha('');
    } catch (err) {
      setError(errorMessage(err, 'No se pudo cargar el gasto.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cardClass}>
      <p className="font-display text-xs font-bold uppercase tracking-wider text-night/60 mb-3">
        Cargar gasto
      </p>
      {sinMiembros ? (
        <p className="text-sm text-ink-muted">Agregá miembros para poder cargar gastos.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <select
            value={pagador}
            onChange={(e) => setPagadorId(e.target.value)}
            className={inputClass}
            aria-label="Quién pagó"
          >
            {grupo.miembros.map((m) => (
              <option key={m.id} value={m.id}>
                Pagó {m.nombre}
              </option>
            ))}
          </select>
          <input
            type="text"
            inputMode="decimal"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder={`Monto (${grupo.moneda})`}
            className={inputClass}
            aria-label="Monto"
          />
          <input
            type="text"
            value={descripcion}
            maxLength={100}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Descripción"
            className={inputClass}
            aria-label="Descripción"
          />
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className={inputClass}
            aria-label="Fecha (opcional)"
          />
          <button type="submit" disabled={!canSubmit} className={buttonClass}>
            {sending ? 'Guardando…' : 'Agregar gasto'}
          </button>
        </div>
      )}
      {error && (
        <p className={errorClass} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
