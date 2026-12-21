import { useState, type FormEvent } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';

interface QuickEntryInputProps {
  onCreated: () => void;
}

export default function QuickEntryInput({ onCreated }: QuickEntryInputProps) {
  const [texto, setTexto] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = texto.trim();
    if (!value || sending) return;

    setSending(true);
    setError(null);
    try {
      await apiFetch('/api/v1/movimientos', {
        method: 'POST',
        body: JSON.stringify({ texto: value }),
      });
      setTexto('');
      onCreated();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.detail) {
        setError(err.detail);
      } else {
        setError('No se pudo registrar el movimiento. Intentá de nuevo.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-night p-4"
    >
      <p className="font-display text-xs font-bold uppercase tracking-wider text-volt mb-3">
        Cargar movimiento
      </p>
      <div className="flex items-center gap-2">
        <input
          id="quick-entry-input"
          type="text"
          inputMode="text"
          enterKeyHint="send"
          autoComplete="off"
          maxLength={500}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ej: café 2000 o cobré 5000 sueldo"
          className="flex-1 min-w-0 px-4 py-3 text-base rounded-xl bg-night-soft text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-volt"
          aria-label="Registrar movimiento"
        />
        <button
          type="submit"
          disabled={sending || !texto.trim()}
          className="w-12 h-12 flex-shrink-0 rounded-xl bg-volt text-night flex items-center justify-center transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-volt-deep"
          aria-label="Enviar"
        >
          <ArrowUpRight size={20} strokeWidth={2.75} />
        </button>
      </div>
      {error && (
        <p className="mt-3 rounded-2xl bg-[#FFE4DE] px-4 py-3 text-sm font-semibold text-night" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
