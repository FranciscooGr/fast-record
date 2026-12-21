import { useCallback, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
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
    <div className="min-h-screen bg-volt flex flex-col justify-between px-6 font-sans"
      style={{ paddingTop: 'calc(3rem + env(safe-area-inset-top))', paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
    >
      <div className="max-w-sm w-full mx-auto">
        <img
          src="/logo.svg"
          alt="FastRecord"
          width={64}
          height={64}
          className="w-16 h-16 rounded-2xl border-2 border-night mb-10"
        />
        <h1 className="font-display text-5xl font-bold tracking-tight text-night leading-none mb-4">
          FastRecord
        </h1>
        <p className="text-base font-medium text-night/70 leading-relaxed max-w-[300px]">
          Registrá tus ingresos y gastos en segundos.
        </p>
      </div>

      <div className="max-w-sm w-full mx-auto rounded-2xl bg-night p-5 flex flex-col items-center gap-4">
        <p className="font-display text-xs font-bold uppercase tracking-wider text-volt self-start">
          Ingresá con tu cuenta
        </p>
        <GoogleSignInButton onCredential={handleCredential} />
        {loading && <p className="text-sm text-white/70">Ingresando…</p>}
        {error && (
          <p className="w-full rounded-2xl border-2 border-night bg-[#FFE4DE] px-4 py-3 text-sm font-semibold text-night" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
