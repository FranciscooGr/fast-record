import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import Avatar from './Avatar';
import { crearPago, errorMessage, type GrupoDetalle, type Transferencia } from '../../hooks/useGrupos';
import { formatMoney } from '../../lib/money';
import { buttonClass, errorClass, inputClass } from './styles';

interface PagoFormProps {
  grupo: GrupoDetalle;
  transferencia: Transferencia;
  onUpdated: (detalle: GrupoDetalle) => void;
}

function hoy(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Registra un pago de liquidación con emisor y receptor fijos (monto editable). */
export default function PagoForm({ grupo, transferencia: t, onUpdated }: PagoFormProps) {
  const [monto, setMonto] = useState(t.monto.toFixed(2));
  const [fecha, setFecha] = useState(hoy);
  const [nota, setNota] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idx = (id: number) => Math.max(0, grupo.miembros.findIndex((m) => m.id === id));
  const montoNormalizado = monto.replace(',', '.').trim();
  const montoValido = /^\d+(\.\d{1,2})?$/.test(montoNormalizado) && Number(montoNormalizado) > 0;
  const supera = montoValido && Number(montoNormalizado) > t.monto;
  const canSubmit = montoValido && !sending;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    setError(null);
    try {
      const detalle = await crearPago(grupo.id, {
        de_id: t.de_id,
        para_id: t.para_id,
        monto: montoNormalizado,
        ...(fecha ? { fecha } : {}),
        ...(nota.trim() ? { nota: nota.trim() } : {}),
      });
      onUpdated(detalle);
    } catch (err) {
      setError(errorMessage(err, 'No se pudo registrar el pago.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex items-center gap-2 rounded-2xl bg-cobalt-soft px-3 py-3">
        <Avatar nombre={t.de} index={idx(t.de_id)} />
        <ArrowRight size={18} strokeWidth={2.75} className="text-cobalt flex-shrink-0" />
        <Avatar nombre={t.para} index={idx(t.para_id)} />
        <p className="ml-1 text-sm text-cobalt-deep min-w-0">
          <span className="font-bold">{t.de}</span> le paga a <span className="font-bold">{t.para}</span>
        </p>
      </div>
      <p className="text-xs text-ink-muted px-1">Sugerido: {formatMoney(t.monto, grupo.moneda)}</p>
      <input
        type="text"
        inputMode="decimal"
        value={monto}
        onChange={(e) => setMonto(e.target.value)}
        placeholder={`Monto (${grupo.moneda})`}
        className={inputClass}
        aria-label="Monto"
      />
      {supera && (
        <p className="rounded-xl bg-volt/40 px-3 py-2 text-xs font-semibold text-night" role="status">
          Esto supera lo que debía; {t.para} pasará a deberle a {t.de}.
        </p>
      )}
      <input
        type="date"
        value={fecha}
        onChange={(e) => setFecha(e.target.value)}
        className={inputClass}
        aria-label="Fecha"
      />
      <input
        type="text"
        value={nota}
        maxLength={100}
        onChange={(e) => setNota(e.target.value)}
        placeholder="Nota (opcional)"
        className={inputClass}
        aria-label="Nota"
      />
      <button type="submit" disabled={!canSubmit} className={buttonClass}>
        {sending ? 'Guardando…' : 'Confirmar pago'}
      </button>
      {error && (
        <p className={errorClass} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
