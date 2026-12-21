import { useCallback, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { API_URL } from '../lib/api';
import { getToken, setToken, setUsuario, type UsuarioSesion } from '../lib/auth';

interface TokenResponse {
  access_token: string;
  token_type: string;
  usuario: UsuarioSesion;
}

export default function Login() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCredential = useCallback(
    async (idToken: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API_URL}/api/v1/auth/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id_token: idToken }),
        });
        if (!res.ok) {
          setError(
            res.status === 429
              ? 'Demasiados intentos. Esperá un momento.'
              : 'No pudimos iniciar sesión con Google. Intentá de nuevo.',
          );
          return;
        }
        const data = (await res.json()) as TokenResponse;
        setToken(data.access_token);
        setUsuario(data.usuario);
        navigate('/', { replace: true });
      } catch {
        setError('No pudimos conectar con el servidor. Intentá de nuevo.');
      } finally {
        setLoading(false);
      }
    },
    [navigate],
  );

  if (getToken()) return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 sm:p-12 text-center selection:bg-brand-200">
      <div className="w-20 h-20 bg-brand-50 text-brand-600 rounded-full flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(45,138,45,0.15)] ring-4 ring-white">
        <ShieldCheck size={36} strokeWidth={1.5} />
      </div>

      <h1 className="text-3xl font-bold tracking-tight text-ink mb-3">FastRecord</h1>
      <p className="text-ink-muted mb-10 max-w-[280px] leading-relaxed">
        Registrá tus ingresos y gastos en segundos. Ingresá con tu cuenta de Google.
      </p>

      <div className="bg-white p-7 rounded-3xl shadow-card w-full max-w-sm border border-brand-50 flex flex-col items-center gap-4">
        <GoogleSignInButton onCredential={handleCredential} />
        {loading && <p className="text-sm text-ink-muted">Ingresando…</p>}
        {error && (
          <p className="text-sm text-red-600 bg-red-50 p-3 rounded-xl w-full" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
