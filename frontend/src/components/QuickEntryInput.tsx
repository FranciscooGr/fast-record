import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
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
      className="bg-white rounded-2xl p-3 shadow-card border border-brand-50/50"
    >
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
          className="flex-1 min-w-0 px-3 py-3 text-sm rounded-xl bg-surface-muted text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand-200"
          aria-label="Registrar movimiento"
        />
        <button
          type="submit"
          disabled={sending || !texto.trim()}
          className="w-12 h-12 flex-shrink-0 rounded-xl bg-brand-600 text-white flex items-center justify-center transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-brand-700"
          aria-label="Enviar"
        >
          <Send size={18} strokeWidth={2.5} />
        </button>
      </div>
      {error && (
        <p className="text-xs font-medium text-red-600 mt-2 px-1" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
