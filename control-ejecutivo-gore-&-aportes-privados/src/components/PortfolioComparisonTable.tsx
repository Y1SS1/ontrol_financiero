import { useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import type { ProjectData } from '../types/project';
import { formatCLP, formatPercent, getTrafficLightConfig } from '../utils/formatters';
import { TrafficLightIndicator } from './TrafficLightIndicator';

interface PortfolioComparisonTableProps {
  projects: ProjectData[];
  onSelectProject: (projectId: string) => void;
}

export function PortfolioComparisonTable({
  projects,
  onSelectProject,
}: PortfolioComparisonTableProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const totals = projects.reduce(
    (acc, p) => {
      acc.gore += p.resumenFinanciero.presupuestoGore;
      acc.privado += p.resumenFinanciero.presupuestoPrivado;
      acc.total += p.resumenFinanciero.presupuestoTotal;
      acc.comprometido += p.resumenFinanciero.comprometido;
      acc.ejecutado += p.resumenFinanciero.ejecutadoPagado;
      acc.saldo += p.resumenFinanciero.saldoDisponible;
      return acc;
    },
    { gore: 0, privado: 0, total: 0, comprometido: 0, ejecutado: 0, saldo: 0 }
  );

  const avgExecPct =
    totals.total > 0 ? Number(((totals.ejecutado / totals.total) * 100).toFixed(1)) : 0;
  const avgTechPct =
    projects.length > 0
      ? Number(
          (
            projects.reduce((acc, p) => acc + p.resumenFinanciero.avanceTecnicoPromedio, 0) /
            projects.length
          ).toFixed(1)
        )
      : 0;

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-6 py-4 ${
          isCollapsed ? '' : 'border-b border-[#E2E8F0]'
        }`}
      >
        <div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
            Matriz Comparativa de Portafolio
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Haz clic en cualquier proyecto para abrir su vista detallada · {projects.length}{' '}
            proyecto{projects.length === 1 ? '' : 's'} en consolidado
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          aria-expanded={!isCollapsed}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
        >
          {isCollapsed ? (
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

      {!isCollapsed && (
      <div className="clean-scroll overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
              <th className="py-3 pl-6 pr-4">Proyecto / Estructura</th>
              <th className="px-4 py-3 text-right">PPTO GORE</th>
              <th className="px-4 py-3 text-right">Aporte Privado</th>
              <th className="px-4 py-3 text-right">Total Vigente</th>
              <th className="px-4 py-3 text-right">Comprometido</th>
              <th className="px-4 py-3 text-right">Ejecutado / Pagado</th>
              <th className="px-4 py-3 text-right">% Financ.</th>
              <th className="px-4 py-3 text-right">% Técnico</th>
              <th className="py-3 pl-4 pr-6 text-left">Semáforo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {projects.map((project) => {
              const r = project.resumenFinanciero;
              const barColor = getTrafficLightConfig(r.semaforoFinanciero).barClass;
              return (
                <tr
                  key={project.id}
                  onClick={() => onSelectProject(project.id)}
                  className="group cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                >
                  <td className="py-3.5 pl-6 pr-4">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#0F172A] group-hover:text-[#1E3A8A]">
                        {project.name}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1E3A8A]" />
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {project.codigoBip} · Formato{' '}
                      {project.estructura === 'numerada' ? 'Numerado (2/3/10)' : 'Estándar (Resumen/PPTO)'}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-[#334155] tabular-nums">
                    {formatCLP(r.presupuestoGore)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-[#334155] tabular-nums">
                    {formatCLP(r.presupuestoPrivado)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                    {formatCLP(r.presupuestoTotal)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-[#334155] tabular-nums">
                    {formatCLP(r.comprometido)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-medium text-[#0F172A] tabular-nums">
                    {formatCLP(r.ejecutadoPagado)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                        {formatPercent(r.porcentajeEjecucion)}
                      </span>
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, r.porcentajeEjecucion)}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-medium text-[#334155] tabular-nums">
                    {formatPercent(r.avanceTecnicoPromedio)}
                  </td>
                  <td className="whitespace-nowrap py-3.5 pl-4 pr-6">
                    <TrafficLightIndicator status={r.semaforoFinanciero} />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-[#CBD5E1] bg-[#F8FAFC] font-semibold text-[#0F172A]">
              <td className="py-3.5 pl-6 pr-4 text-xs">Total Consolidado Portafolio</td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                {formatCLP(totals.gore)}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                {formatCLP(totals.privado)}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                {formatCLP(totals.total)}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                {formatCLP(totals.comprometido)}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                {formatCLP(totals.ejecutado)}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                {formatPercent(avgExecPct)}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                {formatPercent(avgTechPct)}
              </td>
              <td className="py-3.5 pl-4 pr-6 text-xs text-[#64748B]">—</td>
            </tr>
          </tfoot>
        </table>
      </div>
      )}
    </section>
  );
}
