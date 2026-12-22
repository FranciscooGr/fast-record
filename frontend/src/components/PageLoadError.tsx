/**
 * PageLoadError — Aviso cuando no se pudo descargar el código de una página.
 * Pasa, por ejemplo, si hubo un deploy y la pestaña abierta pide un archivo
 * que ya no existe: recargar trae la versión nueva.
 */

import ErrorState from './ErrorState';
import Navbar from './Navbar';

export default function PageLoadError() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center font-sans p-6 pb-nav">
      <ErrorState
        title="No se pudo abrir la página"
        message="Puede haber una versión nueva de la app o un problema de conexión. Recargá para intentar de nuevo."
        retryLabel="Recargar"
        onRetry={() => window.location.reload()}
      />
      <Navbar />
    </div>
  );
}
