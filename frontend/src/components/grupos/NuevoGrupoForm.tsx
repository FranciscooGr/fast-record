import { useState, type FormEvent } from 'react';
import { MONEDAS, crearGrupo, errorMessage, type Grupo, type Moneda } from '../../hooks/useGrupos';
import { buttonClass, cardClass, errorClass, inputClass } from './styles';

interface NuevoGrupoFormProps {
  onCreated: (grupo: Grupo) => void;
}

export default function NuevoGrupoForm({ onCreated }: NuevoGrupoFormProps) {
  const [nombre, setNombre] = useState('');
  const [moneda, setMoneda] = useState<Moneda>('ARS');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const grupo = await crearGrupo(nombre.trim(), moneda);
      setNombre('');
      onCreated(grupo);
    } catch (err) {
      setError(errorMessage(err, 'No se pudo crear el grupo.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cardClass}>
      <p className="font-display text-xs font-bold uppercase tracking-wider text-night/60 mb-3">
        Nuevo grupo
      </p>
      <div className="flex flex-col gap-2">
        <input
          type="text"
          value={nombre}
          maxLength={100}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej: Viaje a Bariloche"
          className={inputClass}
          aria-label="Nombre del grupo"
        />
        <div className="flex gap-2">
          <select
            value={moneda}
            onChange={(e) => setMoneda(e.target.value as Moneda)}
            className={`${inputClass} flex-1`}
            aria-label="Moneda"
          >
            {MONEDAS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <button type="submit" disabled={sending || !nombre.trim()} className={buttonClass}>
            {sending ? 'Creando…' : 'Crear'}
          </button>
        </div>
      </div>
      {error && (
        <p className={errorClass} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
