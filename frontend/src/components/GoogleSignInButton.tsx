import { useEffect, useRef, useState } from 'react';

interface GoogleSignInButtonProps {
  onCredential: (idToken: string) => void;
}

const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export default function GoogleSignInButton({ onCredential }: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  const [scriptError, setScriptError] = useState(false);

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!CLIENT_ID) return;

    let cancelled = false;
    let attempts = 0;

    const tryInit = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      if (!gsi || !containerRef.current) {
        attempts += 1;
        if (attempts > 50) {
          setScriptError(true);
          return;
        }
        window.setTimeout(tryInit, 100);
        return;
      }
      gsi.initialize({
        client_id: CLIENT_ID,
        callback: (response) => callbackRef.current(response.credential),
      });
      gsi.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        width: 300,
        locale: 'es',
      });
    };

    tryInit();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!CLIENT_ID) {
    return (
      <p className="rounded-2xl border-2 border-night bg-[#FFE4DE] px-4 py-3 text-sm font-semibold text-night">
        Falta configurar VITE_GOOGLE_CLIENT_ID.
      </p>
    );
  }

  if (scriptError) {
    return (
      <p className="rounded-2xl border-2 border-night bg-[#FFE4DE] px-4 py-3 text-sm font-semibold text-night">
        No se pudo cargar Google. Revisá tu conexión y recargá la página.
      </p>
    );
  }

  return <div ref={containerRef} className="flex justify-center min-h-[44px]" />;
}
