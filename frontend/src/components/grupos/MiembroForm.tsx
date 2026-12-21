import { useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { agregarMiembro, errorMessage, type GrupoDetalle } from '../../hooks/useGrupos';
import { buttonClass, cardClass, errorClass, inputClass } from './styles';

interface MiembroFormProps {
  grupoId: number;
  onUpdated: (detalle: GrupoDetalle) => void;
}

export default function MiembroForm({ grupoId, onUpdated }: MiembroFormProps) {
  const [nombre, setNombre] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      onUpdated(await agregarMiembro(grupoId, nombre.trim()));
      setNombre('');
    } catch (err) {
      setError(errorMessage(err, 'No se pudo agregar al miembro.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cardClass}>
      <p className="font-display text-xs font-bold uppercase tracking-wider text-night/60 mb-3">
        Agregar miembro
      </p>
      <div className="flex gap-2">
        <input
          type="text"
          value={nombre}
          maxLength={60}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Nombre"
          className={inputClass}
          aria-label="Nombre del miembro"
        />
        <button
          type="submit"
          disabled={sending || !nombre.trim()}
          className={`${buttonClass} flex-shrink-0`}
          aria-label="Agregar miembro"
        >
          <UserPlus size={18} />
        </button>
      </div>
      {error && (
        <p className={errorClass} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
