import { useMemo, useState } from 'react';
import { Search, ArrowUpDown, Download, ChevronDown, ChevronUp } from 'lucide-react';
import type { BudgetLine, FundingSource, TrafficLightStatus } from '../types/project';
import { formatCLP, formatPercent, getTrafficLightConfig } from '../utils/formatters';
import { TrafficLightIndicator } from './TrafficLightIndicator';

interface BudgetTableProps {
  lines: BudgetLine[];
  showProjectColumn: boolean;
}

type SortKey = 'presupuestoVigente' | 'comprometido' | 'ejecutado' | 'saldo' | 'porcentajeEjecucion';

export function BudgetTable({ lines, showProjectColumn }: BudgetTableProps) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'Todas' | FundingSource>('Todas');
  const [semaforoFilter, setSemaforoFilter] = useState<'Todos' | TrafficLightStatus>('Todos');
  const [sortKey, setSortKey] = useState<SortKey>('presupuestoVigente');
  const [sortAsc, setSortAsc] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lines
      .filter((line) => {
        if (sourceFilter !== 'Todas' && line.fuente !== sourceFilter) return false;
        if (semaforoFilter !== 'Todos' && line.semaforo !== semaforoFilter) return false;
        if (!q) return true;
        return (
          line.codigoServicio.toLowerCase().includes(q) ||
          line.componente.toLowerCase().includes(q) ||
          line.descripcion.toLowerCase().includes(q) ||
          (line.proveedor || '').toLowerCase().includes(q) ||
          line.projectName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const diff = a[sortKey] - b[sortKey];
        return sortAsc ? diff : -diff;
      });
  }, [lines, search, sourceFilter, semaforoFilter, sortKey, sortAsc]);

  const totals = useMemo(() => {
    const vigente = filtered.reduce((acc, l) => acc + l.presupuestoVigente, 0);
    const comprometido = filtered.reduce((acc, l) => acc + l.comprometido, 0);
    const ejecutado = filtered.reduce((acc, l) => acc + l.ejecutado, 0);
    const saldo = filtered.reduce((acc, l) => acc + l.saldo, 0);
    const pct = vigente > 0 ? Number(((ejecutado / vigente) * 100).toFixed(1)) : 0;
    return { vigente, comprometido, ejecutado, saldo, pct };
  }, [filtered]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Proyecto',
      'Código Servicio',
      'Componente',
      'Nivel',
      'Descripción',
      'Fuente',
      'Proveedor',
      'Presupuesto Vigente',
      'Comprometido',
      'Ejecutado',
      'Saldo',
      '% Ejecución',
      'Estado',
    ];
    const rows = filtered.map((l) => [
      l.projectName,
      l.codigoServicio,
      l.componente,
      l.nivel,
      l.descripcion,
      l.fuente,
      l.proveedor || '',
      l.presupuestoVigente,
      l.comprometido,
      l.ejecutado,
      l.saldo,
      `${l.porcentajeEjecucion}%`,
      l.estado,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'control_presupuesto_servicios.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white">
      {/* Toolbar */}
      <div
        className={`flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between ${
          isCollapsed ? '' : 'border-b border-[#E2E8F0]'
        }`}
      >
        <div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
            Control Presupuestario y Servicios (PPTO / Control Servicios)
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Mostrando {filtered.length} de {lines.length} partidas · Montos en pesos chilenos (CLP)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isCollapsed && (
            <>
              {/* Search */}
              <div className="relative min-w-[220px] flex-1 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar código, componente o proveedor..."
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>

              {/* Source Filter */}
              <div className="flex items-center rounded-lg bg-[#F1F5F9] p-0.5 text-xs">
                {(['Todas', 'GORE', 'Privado', 'Mixto'] as const).map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                      sourceFilter === src
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>

              {/* Traffic Light Filter */}
              <select
                aria-label="Filtrar por semáforo financiero"
                value={semaforoFilter}
                onChange={(e) => setSemaforoFilter(e.target.value as 'Todos' | TrafficLightStatus)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] focus:border-[#1E3A8A] focus:outline-none"
              >
                <option value="Todos">Semáforo: Todos</option>
                <option value="verde">Verde (≥ 70%)</option>
                <option value="ambar">Ámbar (45%–69%)</option>
                <option value="rojo">Rojo (&lt; 45%)</option>
              </select>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
            </>
          )}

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
      </div>

      {/* Table */}
      {!isCollapsed && (
      <div className="clean-scroll overflow-x-auto">
        <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
              <th className="py-3 pl-5 pr-3">Código / Componente</th>
              {showProjectColumn && <th className="px-3 py-3">Proyecto</th>}
              <th className="px-3 py-3">Servicio / Descripción</th>
              <th className="px-3 py-3">Fuente</th>
              <th className="px-3 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('presupuestoVigente')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  <span>Vigente</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('comprometido')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  <span>Comprometido</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('ejecutado')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  <span>Ejecutado</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('saldo')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  <span>Saldo</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('porcentajeEjecucion')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  <span>% Ejec.</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 pl-3 pr-5">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={showProjectColumn ? 10 : 9}
                  className="px-6 py-10 text-center text-sm text-[#64748B]"
                >
                  No se encontraron partidas que coincidan con los filtros seleccionados.
                </td>
              </tr>
            ) : (
              filtered.map((line) => {
                const barClass = getTrafficLightConfig(line.semaforo).barClass;
                return (
                  <tr key={line.id} className="transition-colors hover:bg-[#F8FAFC]">
                    <td className="py-3.5 pl-5 pr-3 align-top">
                      <p className="font-mono text-xs font-semibold text-[#1E3A8A]">
                        {line.codigoServicio}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#0F172A]">
                        {line.componente}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {line.itemCargo} · {line.nivel}
                      </p>
                    </td>
                    {showProjectColumn && (
                      <td className="px-3 py-3.5 align-top text-xs text-[#475569]">
                        {line.projectName}
                      </td>
                    )}
                    <td className="max-w-[260px] px-3 py-3.5 align-top">
                      <p className="text-xs leading-snug text-[#0F172A]">{line.descripcion}</p>
                      {line.proveedor && (
                        <p className="mt-0.5 text-[11px] text-[#64748B]">{line.proveedor}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 align-top text-xs font-medium text-[#334155]">
                      {line.fuente}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                      {formatCLP(line.presupuestoVigente)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs text-[#334155] tabular-nums">
                      {formatCLP(line.comprometido)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs font-medium text-[#0F172A] tabular-nums">
                      {formatCLP(line.ejecutado)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right align-top font-mono text-xs text-[#475569] tabular-nums">
                      {formatCLP(line.saldo)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right align-top">
                      <div className="flex flex-col items-end gap-1">
                        <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                          {formatPercent(line.porcentajeEjecucion)}
                        </span>
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#E2E8F0]">
                          <div
                            className={`h-full rounded-full ${barClass}`}
                            style={{ width: `${Math.min(100, line.porcentajeEjecucion)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3.5 pl-3 pr-5 align-top">
                      <TrafficLightIndicator status={line.semaforo} label={line.estado} compact />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-[#CBD5E1] bg-[#F8FAFC] font-semibold text-[#0F172A]">
                <td colSpan={showProjectColumn ? 4 : 3} className="py-3.5 pl-5 pr-3 text-xs">
                  Subtotal Filtrado ({filtered.length} registros)
                </td>
                <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                  {formatCLP(totals.vigente)}
                </td>
                <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                  {formatCLP(totals.comprometido)}
                </td>
                <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                  {formatCLP(totals.ejecutado)}
                </td>
                <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                  {formatCLP(totals.saldo)}
                </td>
                <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                  {formatPercent(totals.pct)}
                </td>
                <td className="py-3.5 pl-3 pr-5 text-xs text-[#64748B]">—</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      )}
    </section>
  );
}
