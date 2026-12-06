import type { TrafficLightStatus } from '../types/project';
import { formatCLP, formatPercent, getTrafficLightConfig } from '../utils/formatters';
import { TrafficLightIndicator } from './TrafficLightIndicator';

export interface ConsolidatedMetrics {
  presupuestoTotal: number;
  presupuestoGore: number;
  presupuestoPrivado: number;
  comprometido: number;
  ejecutadoPagado: number;
  saldoDisponible: number;
  porcentajeComprometido: number;
  porcentajeEjecucion: number;
  avanceTecnicoPromedio: number;
  semaforoFinanciero: TrafficLightStatus;
  semaforoTecnico: TrafficLightStatus;
  totalAlertasCriticas: number;
}

interface KpiGridProps {
  metrics: ConsolidatedMetrics;
}

export function KpiGrid({ metrics }: KpiGridProps) {
  const goreShare =
    metrics.presupuestoTotal > 0
      ? (metrics.presupuestoGore / metrics.presupuestoTotal) * 100
      : 0;
  const privadoShare =
    metrics.presupuestoTotal > 0
      ? (metrics.presupuestoPrivado / metrics.presupuestoTotal) * 100
      : 0;

  const execBarColor = getTrafficLightConfig(metrics.semaforoFinanciero).barClass;
  const techBarColor = getTrafficLightConfig(metrics.semaforoTecnico).barClass;

  return (
    <section
      aria-label="Indicadores financieros y técnicos clave"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5"
    >
      {/* KPI 1: Presupuesto Total Vigente */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">Presupuesto Total Vigente</p>
          <p className="mt-2 font-mono text-xl font-semibold tracking-tight text-[#0F172A] tabular-nums xl:text-2xl">
            {formatCLP(metrics.presupuestoTotal)}
          </p>
        </div>
        <div className="mt-4 space-y-1.5 border-t border-[#F1F5F9] pt-3 text-xs">
          <div className="flex items-center justify-between text-[#475569]">
            <span>GORE ({formatPercent(goreShare, 0)})</span>
            <span className="font-mono font-medium text-[#0F172A] tabular-nums">
              {formatCLP(metrics.presupuestoGore)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#475569]">
            <span>Privado ({formatPercent(privadoShare, 0)})</span>
            <span className="font-mono font-medium text-[#0F172A] tabular-nums">
              {formatCLP(metrics.presupuestoPrivado)}
            </span>
          </div>
        </div>
      </div>

      {/* KPI 2: Comprometido */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">Monto Comprometido</p>
          <p className="mt-2 font-mono text-xl font-semibold tracking-tight text-[#0F172A] tabular-nums xl:text-2xl">
            {formatCLP(metrics.comprometido)}
          </p>
        </div>
        <div className="mt-4 border-t border-[#F1F5F9] pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#64748B]">Compromiso s/ PPTO</span>
            <span className="font-mono font-semibold text-[#1E3A8A] tabular-nums">
              {formatPercent(metrics.porcentajeComprometido)}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className="h-full rounded-full bg-[#1E3A8A] transition-all duration-200"
              style={{ width: `${Math.min(100, Math.max(0, metrics.porcentajeComprometido))}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI 3: Ejecución / Pagado DAF */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#64748B]">Ejecutado / Pagado DAF</p>
          </div>
          <p className="mt-2 font-mono text-xl font-semibold tracking-tight text-[#0F172A] tabular-nums xl:text-2xl">
            {formatCLP(metrics.ejecutadoPagado)}
          </p>
        </div>
        <div className="mt-4 border-t border-[#F1F5F9] pt-3">
          <div className="flex items-center justify-between text-xs">
            <TrafficLightIndicator
              status={metrics.semaforoFinanciero}
              label={`${formatPercent(metrics.porcentajeEjecucion)} ejecutado`}
            />
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-all duration-200 ${execBarColor}`}
              style={{ width: `${Math.min(100, Math.max(0, metrics.porcentajeEjecucion))}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI 4: Saldo por Ejecutar */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">Saldo por Ejecutar</p>
          <p className="mt-2 font-mono text-xl font-semibold tracking-tight text-[#0F172A] tabular-nums xl:text-2xl">
            {formatCLP(metrics.saldoDisponible)}
          </p>
        </div>
        <div className="mt-4 space-y-1.5 border-t border-[#F1F5F9] pt-3 text-xs">
          <div className="flex items-center justify-between text-[#475569]">
            <span>Comprometido por pagar</span>
            <span className="font-mono font-medium text-[#0F172A] tabular-nums">
              {formatCLP(Math.max(0, metrics.comprometido - metrics.ejecutadoPagado))}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#475569]">
            <span>Sin comprometer</span>
            <span className="font-mono font-medium text-[#0F172A] tabular-nums">
              {formatCLP(Math.max(0, metrics.presupuestoTotal - metrics.comprometido))}
            </span>
          </div>
        </div>
      </div>

      {/* KPI 5: Avance Técnico Promedio */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <p className="text-xs font-medium text-[#64748B]">Avance Técnico Promedio</p>
          <p className="mt-2 font-mono text-xl font-semibold tracking-tight text-[#0F172A] tabular-nums xl:text-2xl">
            {formatPercent(metrics.avanceTecnicoPromedio)}
          </p>
        </div>
        <div className="mt-4 border-t border-[#F1F5F9] pt-3">
          <div className="flex items-center justify-between text-xs">
            <TrafficLightIndicator status={metrics.semaforoTecnico} />
            {metrics.totalAlertasCriticas > 0 && (
              <span className="font-medium text-[#B91C1C]">
                {metrics.totalAlertasCriticas} crítica{metrics.totalAlertasCriticas > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-all duration-200 ${techBarColor}`}
              style={{ width: `${Math.min(100, Math.max(0, metrics.avanceTecnicoPromedio))}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
