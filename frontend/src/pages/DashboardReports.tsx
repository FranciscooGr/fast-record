/**
 * DashboardReports — Reporte de un mes comparado con el anterior.
 *
 * El hero y el selector quedan visibles durante la carga y el error, para poder
 * cambiar de mes igual.
 */

import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';

import { useReporteMensual, type ReporteMensual } from '../hooks/useReporteMensual';
import { mesActualAr } from '../lib/fechas';
import { formatMonto } from '../lib/money';
import ErrorState from '../components/ErrorState';
import FitAmount from '../components/FitAmount';
import Navbar from '../components/Navbar';
import PageHero from '../components/PageHero';
import GastosHormiga from '../components/reportes/GastosHormiga';
import IngresosVsGastos from '../components/reportes/IngresosVsGastos';
import MesSelector from '../components/reportes/MesSelector';
import QueCambio from '../components/reportes/QueCambio';
import ReportesSkeleton, { BalanceSkeleton } from '../components/reportes/ReportesSkeleton';
import RitmoMes from '../components/reportes/RitmoMes';

function BalanceNeto({ balance }: { balance: ReporteMensual['balance'] }) {
  const positivo = balance.neto >= 0;
  const Icono = positivo ? TrendingUp : TrendingDown;
  return (
    <>
      <p className="font-display text-xs font-bold uppercase tracking-wider text-night/60 mb-1 flex items-center gap-1.5">
        <Icono size={14} strokeWidth={2.75} aria-hidden="true" />
        Balance neto
      </p>
      <p className={positivo ? 'text-night' : 'text-red-600'}>
        <FitAmount text={formatMonto(balance.neto)} maxRem={3.75} />
      </p>
      <div className="flex flex-wrap items-center gap-x-4 mt-3 text-sm font-bold text-night">
        <span><span className="sr-only">Ingresos </span>+{formatMonto(balance.ingresos)}</span>
        <span className="text-night/60">
          <span className="sr-only">Gastos </span>-{formatMonto(balance.egresos)}
        </span>
      </div>
    </>
  );
}

export default function DashboardReports() {
  const [mes, setMes] = useState(mesActualAr);
  const { reporte, isLoading, reintentar } = useReporteMensual(mes);

  let contenido;
  if (reporte) {
    contenido = (
      <>
        <RitmoMes reporte={reporte} />
        <IngresosVsGastos reporte={reporte} />
        <QueCambio reporte={reporte} />
        <GastosHormiga reporte={reporte} />
      </>
    );
  } else if (isLoading) {
    contenido = <ReportesSkeleton />;
  } else {
    contenido = (
      <div className="pt-10">
        <ErrorState
          message="No se pudieron cargar los reportes. Revisá tu conexión e intentá de nuevo."
          onRetry={reintentar}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface font-sans pb-nav">
      <PageHero tone="volt">
        <h1 className="font-display text-5xl font-bold text-night tracking-tight leading-none mb-6">Reportes</h1>
        <MesSelector mes={mes} mesActual={mesActualAr()} onChange={setMes} />
        <div className="mt-auto pt-6">
          {reporte ? <BalanceNeto balance={reporte.balance} /> : isLoading && <BalanceSkeleton />}
        </div>
      </PageHero>

      <main className="max-w-xl mx-auto px-5">{contenido}</main>

      <Navbar />
    </div>
  );
}
