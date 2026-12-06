import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import type { ProjectAlert, TechnicalIndicator, TrafficLightStatus } from '../types/project';
import { formatPercent, formatShortDate, getTrafficLightConfig } from '../utils/formatters';
import { TrafficLightIndicator } from './TrafficLightIndicator';

interface TechnicalIndicatorsSectionProps {
  indicators: TechnicalIndicator[];
  alerts: ProjectAlert[];
  showProjectColumn: boolean;
}

const DEFAULT_VISIBLE_ALERTS = 10;

export function TechnicalIndicatorsSection({
  indicators,
  alerts,
  showProjectColumn,
}: TechnicalIndicatorsSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'Todos' | TrafficLightStatus>('Todos');
  const [alertSeverityFilter, setAlertSeverityFilter] = useState<'Todas' | TrafficLightStatus>('Todas');
  const [isIndicatorsCollapsed, setIsIndicatorsCollapsed] = useState(false);
  const [isAlertsCollapsed, setIsAlertsCollapsed] = useState(false);
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  const filteredIndicators = useMemo(() => {
    if (statusFilter === 'Todos') return indicators;
    return indicators.filter((ind) => ind.semaforo === statusFilter);
  }, [indicators, statusFilter]);

  const sortedAlerts = useMemo(() => {
    const order: Record<TrafficLightStatus, number> = { rojo: 0, ambar: 1, verde: 2 };
    return [...alerts]
      .filter((a) => (alertSeverityFilter === 'Todas' ? true : a.severidad === alertSeverityFilter))
      .sort((a, b) => order[a.severidad] - order[b.severidad]);
  }, [alerts, alertSeverityFilter]);

  const visibleAlerts = showAllAlerts
    ? sortedAlerts
    : sortedAlerts.slice(0, DEFAULT_VISIBLE_ALERTS);

  return (
    <div className="space-y-6">
      {/* Technical Indicators Table */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white">
        <div
          className={`flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between ${
            isIndicatorsCollapsed ? '' : 'border-b border-[#E2E8F0]'
          }`}
        >
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
              Indicadores Técnicos y Avance Físico (Indicadores ficha / 10 Avance)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Seguimiento de metas comprometidas versus avance real acumulado y brecha programática ·{' '}
              {indicators.length} indicador{indicators.length === 1 ? '' : 'es'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isIndicatorsCollapsed && (
              <div className="flex items-center rounded-lg bg-[#F1F5F9] p-0.5 text-xs">
                {(
                  [
                    { id: 'Todos', label: `Todos (${indicators.length})` },
                    { id: 'verde', label: 'En curso' },
                    { id: 'ambar', label: 'Observación' },
                    { id: 'rojo', label: 'Crítico' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                      statusFilter === opt.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsIndicatorsCollapsed((prev) => !prev)}
              aria-expanded={!isIndicatorsCollapsed}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              {isIndicatorsCollapsed ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Expandir</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Minimizar</span>
                </>
              )}
            </button>
          </div>
        </div>

        {!isIndicatorsCollapsed && (
          <div className="clean-scroll overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-3 pl-5 pr-3">Código / Componente</th>
                  {showProjectColumn && <th className="px-3 py-3">Proyecto</th>}
                  <th className="px-3 py-3">Indicador / Entregable</th>
                  <th className="px-3 py-3 text-right">Meta</th>
                  <th className="px-3 py-3 text-right">Programado</th>
                  <th className="px-3 py-3 text-right">Avance Real</th>
                  <th className="px-3 py-3 text-right">% Cumplimiento</th>
                  <th className="px-3 py-3 text-right">Brecha</th>
                  <th className="py-3 pl-3 pr-5">Semáforo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredIndicators.length === 0 ? (
                  <tr>
                    <td
                      colSpan={showProjectColumn ? 9 : 8}
                      className="px-6 py-8 text-center text-sm text-[#64748B]"
                    >
                      No existen indicadores técnicos para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  filteredIndicators.map((ind) => {
                    const barClass = getTrafficLightConfig(ind.semaforo).barClass;
                    const brechaClass =
                      ind.brecha >= 0
                        ? 'text-[#047857]'
                        : ind.brecha >= -10
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]';

                    return (
                      <tr key={ind.id} className="transition-colors hover:bg-[#F8FAFC]">
                        <td className="py-3.5 pl-5 pr-3 align-top">
                          <p className="font-mono text-xs font-semibold text-[#1E3A8A]">
                            {ind.codigo}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-[#0F172A]">
                            {ind.componente}
                          </p>
                        </td>
                        {showProjectColumn && (
                          <td className="px-3 py-3.5 align-top text-xs text-[#475569]">
                            {ind.projectName}
                          </td>
                        )}
                        <td className="max-w-[280px] px-3 py-3.5 align-top">
                          <p className="text-xs leading-snug text-[#0F172A]">{ind.indicador}</p>
                          {ind.responsable && (
                            <p className="mt-0.5 text-[11px] text-[#64748B]">{ind.responsable}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs text-[#334155] tabular-nums">
                          {ind.meta.toLocaleString('es-CL')} {ind.unidad}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs text-[#64748B] tabular-nums">
                          {ind.avanceProgramado.toLocaleString('es-CL')}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                          {ind.avanceReal.toLocaleString('es-CL')}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right align-top">
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                              {formatPercent(ind.porcentajeCumplimiento)}
                            </span>
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#E2E8F0]">
                              <div
                                className={`h-full rounded-full ${barClass}`}
                                style={{ width: `${Math.min(100, ind.porcentajeCumplimiento)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs font-semibold tabular-nums ${brechaClass}`}
                        >
                          {ind.brecha > 0 ? `+${formatPercent(ind.brecha)}` : formatPercent(ind.brecha)}
                        </td>
                        <td className="whitespace-nowrap py-3.5 pl-3 pr-5 align-top">
                          <TrafficLightIndicator status={ind.semaforo} label={ind.estado} compact />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Alerts & Governance Register */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white">
        <div
          className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
            isAlertsCollapsed ? '' : 'border-b border-[#E2E8F0]'
          }`}
        >
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
              Alertas de Gestión y Riesgos Activos (Resumen y Alertas)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Hallazgos financieros, contractuales, técnicos y observaciones DAF ·{' '}
              <span className="font-medium text-[#334155]">
                {sortedAlerts.length} registro{sortedAlerts.length === 1 ? '' : 's'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isAlertsCollapsed && alerts.length > 0 && (
              <div className="flex items-center rounded-lg bg-[#F1F5F9] p-0.5 text-xs">
                {(
                  [
                    { id: 'Todas', label: `Todas (${alerts.length})` },
                    { id: 'rojo', label: 'Críticas' },
                    { id: 'ambar', label: 'Observación' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAlertSeverityFilter(opt.id);
                      setShowAllAlerts(false);
                    }}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                      alertSeverityFilter === opt.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsAlertsCollapsed((prev) => !prev)}
              aria-expanded={!isAlertsCollapsed}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              {isAlertsCollapsed ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Expandir</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Minimizar</span>
                </>
              )}
            </button>
          </div>
        </div>

        {!isAlertsCollapsed && (
          <>
            {sortedAlerts.length === 0 ? (
              <div className="flex items-center justify-center gap-2 px-6 py-10 text-sm text-[#047857]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Sin alertas críticas ni observaciones pendientes en esta vista.</span>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-[#E2E8F0]">
                  {visibleAlerts.map((alert) => {
                    const cfg = getTrafficLightConfig(alert.severidad);
                    return (
                      <li
                        key={alert.id}
                        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${cfg.softBgClass} ${cfg.textClass}`}
                          >
                            <AlertTriangle className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                              <TrafficLightIndicator
                                status={alert.severidad}
                                label={
                                  alert.severidad === 'rojo'
                                    ? 'Crítica'
                                    : alert.severidad === 'ambar'
                                      ? 'Observación'
                                      : 'Informativa'
                                }
                              />
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#334155]">{alert.tipo}</span>
                              <span aria-hidden="true">·</span>
                              <span>{alert.componente}</span>
                              {showProjectColumn && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-[#0F172A]">
                                    {alert.projectName}
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-medium text-[#0F172A]">
                              {alert.descripcion}
                            </p>
                            {alert.accionSugerida && (
                              <p className="mt-1 text-xs text-[#475569]">
                                <span className="font-medium text-[#334155]">
                                  Acción sugerida:
                                </span>{' '}
                                {alert.accionSugerida}
                              </p>
                            )}
                          </div>
                        </div>

                        {alert.fechaLimite && (
                          <div className="flex shrink-0 items-center gap-1.5 text-xs text-[#64748B] sm:pt-0.5">
                            <Clock className="h-3.5 w-3.5" />
                            <span className="font-mono tabular-nums">
                              Plazo: {formatShortDate(alert.fechaLimite)}
                            </span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {sortedAlerts.length > DEFAULT_VISIBLE_ALERTS && (
                  <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 text-xs">
                    <span className="text-[#64748B]">
                      Mostrando {visibleAlerts.length} de {sortedAlerts.length} registros
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllAlerts((prev) => !prev)}
                      className="font-medium text-[#1E3A8A] transition-colors hover:text-[#0F172A]"
                    >
                      {showAllAlerts
                        ? `Mostrar solo los primeros ${DEFAULT_VISIBLE_ALERTS}`
                        : `Mostrar todos (${sortedAlerts.length})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
