import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import DashboardReports from './pages/DashboardReports';
import Grupos from './pages/Grupos';
import GrupoDetalle from './pages/GrupoDetalle';
import RequireAuth from './components/RequireAuth';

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
              <DashboardReports />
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
