import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Grupos from './pages/Grupos';
import GrupoDetalle from './pages/GrupoDetalle';
import PageLoadError from './components/PageLoadError';
import RequireAuth from './components/RequireAuth';
import { ReportesPageSkeleton } from './components/reportes/ReportesSkeleton';

// Aparte del resto: es la única página que usa Recharts.
const DashboardReports = lazy(() =>
  import('./pages/DashboardReports').catch(() => ({ default: PageLoadError })),
);

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/reports"
          element={
            <RequireAuth>
              <Suspense fallback={<ReportesPageSkeleton />}>
                <DashboardReports />
              </Suspense>
            </RequireAuth>
          }
        />
        <Route
          path="/grupos"
          element={
            <RequireAuth>
              <Grupos />
            </RequireAuth>
          }
        />
        <Route
          path="/grupos/:id"
          element={
            <RequireAuth>
              <GrupoDetalle />
            </RequireAuth>
          }
        />
        <Route path="/d/*" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
