import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import type { CostItemCategory, ProjectData } from '../types/project';
import { isValidFunderName } from '../services/excelParser';
import { formatCLP, formatCLPCompact, formatPercent } from '../utils/formatters';

interface ExecutiveChartsProps {
  projects: ProjectData[];
  isConsolidated: boolean;
}

const COST_ITEM_COLORS: Record<CostItemCategory, string> = {
  Operación: '#1E3A8A',
  RRHH: '#0EA5E9',
  Difusión: '#F59E0B',
  'Gastos Administrativos': '#64748B',
};

const FUNDING_COLORS = [
  '#0F172A', // Aporte GORE
  '#10B981', // 1st Private/Intl
  '#2563EB', // 2nd Private/Intl
  '#F59E0B', // 3rd Private/Intl
  '#0D9488', // 4th
  '#6366F1', // 5th
];

interface TooltipEntry {
  name?: string;
  value?: number;
  color?: string;
  payload?: {
    fullName?: string;
    total?: number;
    percentShare?: number;
    presupuesto?: number;
    comprometido?: number;
    pagado?: number;
    saldoDisponible?: number;
  };
}

interface ClpTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
  showShare?: boolean;
}

function ClpTooltip({ active, payload, label, showShare = false }: ClpTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-sm">
      {label && <p className="mb-1.5 text-xs font-semibold text-[#0F172A]">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value || 0);
          const share = entry.payload?.percentShare;
          return (
            <div key={idx} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-[#475569]">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color || '#1E3A8A' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {formatCLP(val)}
                {showShare && typeof share === 'number' ? ` (${formatPercent(share)})` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ComponentBarTooltip({ active, payload }: ClpTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const ppto = row.presupuesto || 0;
  const comp = row.comprometido || 0;
  const saldo = row.saldoDisponible || 0;
  const pagado = row.pagado || 0;
  const pctComp = ppto > 0 ? (comp / ppto) * 100 : 0;

  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-sm">
      <p className="mb-2 max-w-[240px] text-xs font-semibold text-[#0F172A]">{row.fullName}</p>
      <div className="space-y-1 text-xs">
        <div className="flex items-center justify-between gap-5">
          <span className="text-[#475569]">Presupuesto Aprobado</span>
          <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
            {formatCLP(ppto)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[#475569]">
            <span className="h-2 w-2 rounded-full bg-[#1E3A8A]" />
            Comprometido ({formatPercent(pctComp, 0)})
          </span>
          <span className="font-mono font-semibold text-[#1E3A8A] tabular-nums">
            {formatCLP(comp)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[#475569]">
            <span className="h-2 w-2 rounded-full bg-[#CBD5E1]" />
            Saldo Disponible
          </span>
          <span className="font-mono font-medium text-[#334155] tabular-nums">
            {formatCLP(saldo)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-[#F1F5F9] pt-1">
          <span className="text-[#64748B]">Pagado Real</span>
          <span className="font-mono font-medium text-[#047857] tabular-nums">
            {formatCLP(pagado)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ExecutiveCharts({ projects }: ExecutiveChartsProps) {
  const [flowMode, setFlowMode] = useState<'mensual' | 'acumulado'>('acumulado');

  // 1. PieChart: Distribución del Presupuesto por Ítem de Cargo (Operación, RRHH, Difusión, Gastos Administrativos)
  const costItemData = useMemo(() => {
    const totals: Record<CostItemCategory, number> = {
      Operación: 0,
      RRHH: 0,
      Difusión: 0,
      'Gastos Administrativos': 0,
    };

    for (const p of projects) {
      if (p.budgetLines.length > 0) {
        for (const line of p.budgetLines) {
          const cat: CostItemCategory = line.itemCargo || 'Operación';
          totals[cat] += Math.max(0, line.presupuestoVigente);
        }
      } else if (p.resumenFinanciero.presupuestoTotal > 0) {
        totals.Operación += p.resumenFinanciero.presupuestoTotal;
      }
    }

    const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);

    return (Object.keys(totals) as CostItemCategory[])
      .map((name) => {
        const value = totals[name];
        return {
          name,
          value,
          color: COST_ITEM_COLORS[name],
          percentShare: grandTotal > 0 ? Number(((value / grandTotal) * 100).toFixed(1)) : 0,
        };
      })
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [projects]);

  const totalCostBudget = costItemData.reduce((acc, d) => acc + d.value, 0);

  // 2. DonutChart: Origen del Financiamiento (Aporte GORE vs Privados / Internacionales, máximo 6 segmentos limpios)
  const fundingOriginData = useMemo(() => {
    let goreTotal = 0;
    const privateMap = new Map<string, { label: string; amount: number }>();

    const normalizeKey = (label: string): string =>
      label
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    const addPrivateOrigin = (rawName: string, amount: number) => {
      if (amount <= 0) return;
      if (!isValidFunderName(rawName)) return;

      const trimmed = rawName.trim();
      const norm = normalizeKey(trimmed);

      let canonicalLabel = trimmed;
      if (norm.includes('bloomberg')) {
        canonicalLabel = 'Aporte Bloomberg';
      } else if (norm.includes('balloon')) {
        canonicalLabel = 'Balloon Latam (Aporte Valorizado)';
      } else if (norm === 'aportes privados' || norm === 'otros aportes privados') {
        canonicalLabel = 'Otros Aportes Privados';
      }

      const key = normalizeKey(canonicalLabel);
      const prev = privateMap.get(key);
      if (prev) {
        prev.amount += amount;
      } else {
        privateMap.set(key, { label: canonicalLabel, amount });
      }
    };

    for (const p of projects) {
      if (p.fundingOrigins && p.fundingOrigins.length > 0) {
        for (const orig of p.fundingOrigins) {
          if (orig.amount <= 0) continue;
          if (orig.category === 'GORE' || normalizeKey(orig.name).includes('gore')) {
            goreTotal += orig.amount;
          } else {
            addPrivateOrigin(orig.name, orig.amount);
          }
        }
      } else {
        if (p.resumenFinanciero.presupuestoGore > 0) {
          goreTotal += p.resumenFinanciero.presupuestoGore;
        }
        if (p.resumenFinanciero.presupuestoPrivado > 0) {
          addPrivateOrigin('Otros Aportes Privados', p.resumenFinanciero.presupuestoPrivado);
        }
      }
    }

    const otrosKey = normalizeKey('Otros Aportes Privados');
    let otrosAmount = privateMap.get(otrosKey)?.amount || 0;
    privateMap.delete(otrosKey);

    const namedPrivate = Array.from(privateMap.values()).sort((a, b) => b.amount - a.amount);

    const MAX_SEGMENTS = 6;
    const goreSlots = goreTotal > 0 ? 1 : 0;
    const availablePrivateSlots = Math.max(1, MAX_SEGMENTS - goreSlots);

    const finalEntries: { name: string; category: 'GORE' | 'Privado'; amount: number }[] = [];
    if (goreTotal > 0) {
      finalEntries.push({ name: 'Aporte GORE', category: 'GORE', amount: goreTotal });
    }

    const needsOtrosBucket =
      otrosAmount > 0 || namedPrivate.length > availablePrivateSlots;

    if (needsOtrosBucket) {
      const keepCount = Math.max(1, availablePrivateSlots - 1);
      const topNamed = namedPrivate.slice(0, keepCount);
      const overflow = namedPrivate.slice(keepCount);
      for (const item of topNamed) {
        finalEntries.push({ name: item.label, category: 'Privado', amount: item.amount });
      }
      const combinedOtros =
        otrosAmount + overflow.reduce((acc, item) => acc + item.amount, 0);
      if (combinedOtros > 0) {
        finalEntries.push({
          name: 'Otros Aportes Privados',
          category: 'Privado',
          amount: combinedOtros,
        });
      }
    } else {
      for (const item of namedPrivate) {
        finalEntries.push({ name: item.label, category: 'Privado', amount: item.amount });
      }
    }

    const grandTotal = finalEntries.reduce((acc, item) => acc + item.amount, 0);
    let privateColorIdx = 0;

    return finalEntries.map((item) => {
      const color =
        item.category === 'GORE'
          ? '#0F172A'
          : FUNDING_COLORS[(privateColorIdx++ % (FUNDING_COLORS.length - 1)) + 1];
      return {
        name: item.name,
        category: item.category,
        value: item.amount,
        color,
        percentShare: grandTotal > 0 ? Number(((item.amount / grandTotal) * 100).toFixed(1)) : 0,
      };
    });
  }, [projects]);

  const totalFunding = fundingOriginData.reduce((acc, d) => acc + d.value, 0);
  const gorePct =
    totalFunding > 0
      ? Number(
          (
            (fundingOriginData
              .filter((d) => d.category === 'GORE')
              .reduce((acc, d) => acc + d.value, 0) /
              totalFunding) *
            100
          ).toFixed(1)
        )
      : 0;

  // 3. AreaChart Doble: Flujo Financiero Mensual Planificado vs. Ejecutado
  const cashflowChartData = useMemo(() => {
    const map = new Map<
      string,
      { sortKey: string; label: string; planificado: number; ejecutado: number }
    >();

    for (const p of projects) {
      const points = p.monthlyCashflow || [];
      points.forEach((pt, idx) => {
        const key = pt.monthKey || `idx-${String(idx).padStart(2, '0')}-${pt.label}`;
        const existing = map.get(key);
        if (existing) {
          existing.planificado += pt.planificado;
          existing.ejecutado += pt.ejecutado;
        } else {
          map.set(key, {
            sortKey: pt.monthKey || `9999-${String(idx).padStart(2, '0')}`,
            label: pt.label,
            planificado: pt.planificado,
            ejecutado: pt.ejecutado,
          });
        }
      });
    }

    const sorted = Array.from(map.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    let planAcc = 0;
    let execAcc = 0;

    return sorted.map((row) => {
      planAcc += row.planificado;
      execAcc += row.ejecutado;
      return {
        label: row.label,
        Planificado: flowMode === 'acumulado' ? planAcc : row.planificado,
        Ejecutado: flowMode === 'acumulado' ? execAcc : row.ejecutado,
      };
    });
  }, [projects, flowMode]);

  const totalPaidInView = projects.reduce(
    (acc, p) => acc + p.resumenFinanciero.ejecutadoPagado,
    0
  );

  // 4. Horizontal BarChart: Top Compromisos y Presupuesto por Componente (Comprometido vs Saldo Disponible)
  const componentBarsData = useMemo(() => {
    const map = new Map<
      string,
      {
        fullName: string;
        presupuesto: number;
        comprometido: number;
        pagado: number;
      }
    >();

    for (const p of projects) {
      if (p.budgetLines.length > 0) {
        for (const line of p.budgetLines) {
          const key = line.componente || 'Componente General';
          const prev = map.get(key) || {
            fullName: key,
            presupuesto: 0,
            comprometido: 0,
            pagado: 0,
          };
          prev.presupuesto += line.presupuestoVigente;
          prev.comprometido += line.comprometido;
          prev.pagado += line.ejecutado;
          map.set(key, prev);
        }
      } else if (p.resumenFinanciero.presupuestoTotal > 0) {
        map.set(p.name, {
          fullName: p.name,
          presupuesto: p.resumenFinanciero.presupuestoTotal,
          comprometido: p.resumenFinanciero.comprometido,
          pagado: p.resumenFinanciero.ejecutadoPagado,
        });
      }
    }

    return Array.from(map.values())
      .filter((c) => c.presupuesto > 0 || c.comprometido > 0)
      .sort((a, b) => b.presupuesto - a.presupuesto)
      .slice(0, 8)
      .map((c) => {
        const cappedComprometido = Math.min(c.comprometido, c.presupuesto || c.comprometido);
        const saldoDisponible = Math.max(0, c.presupuesto - cappedComprometido);
        return {
          name: c.fullName.length > 26 ? `${c.fullName.slice(0, 24)}…` : c.fullName,
          fullName: c.fullName,
          presupuesto: c.presupuesto,
          comprometido: c.comprometido,
          pagado: c.pagado,
          Comprometido: cappedComprometido,
          'Saldo Disponible': saldoDisponible,
          saldoDisponible,
        };
      });
  }, [projects]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* 1. PieChart — Distribución del Presupuesto por Ítem de Cargo */}
      <section className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-12">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
            Presupuesto por Ítem de Cargo
          </h2>
          <span className="font-mono text-xs font-medium text-[#64748B] tabular-nums">
            {formatCLP(totalCostBudget)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
          <div className="h-[240px] w-full sm:col-span-5">
            {costItemData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={costItemData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={94}
                    paddingAngle={1.5}
                  >
                    {costItemData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.color}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<ClpTooltip showShare />} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                Sin partidas presupuestarias.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:col-span-7 md:grid-cols-2">
            {costItemData.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-3 border-b border-[#F1F5F9] pb-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#334155]">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.name}</span>
                  </div>
                  <p className="mt-1 pl-4.5 font-mono text-xs text-[#64748B] tabular-nums">
                    {formatCLP(item.value)}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {formatPercent(item.percentShare)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. DonutChart — Origen del Financiamiento (GORE vs Privados / Internacionales) */}
      <section className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-12">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
            Origen del Financiamiento
          </h2>
          <span className="text-xs font-medium text-[#64748B]">
            GORE {formatPercent(gorePct, 0)} · Privado/Intl {formatPercent(100 - gorePct, 0)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
          <div className="relative h-[240px] w-full sm:col-span-5">
            {fundingOriginData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={fundingOriginData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={94}
                      paddingAngle={2}
                    >
                      {fundingOriginData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.color}
                          stroke="#FFFFFF"
                          strokeWidth={2}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<ClpTooltip showShare />} />
                  </PieChart>
                </ResponsiveContainer>
                {/* Crisp centered KPI inside Donut */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-medium text-[#64748B]">Total Aprobado</span>
                  <span className="font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                    {formatCLPCompact(totalFunding)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                Sin datos de financiamiento.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:col-span-7 md:grid-cols-2">
            {fundingOriginData.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-3 border-b border-[#F1F5F9] pb-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#334155]">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate" title={item.name}>
                      {item.name}
                    </span>
                  </div>
                  <p className="mt-1 pl-4.5 font-mono text-xs text-[#64748B] tabular-nums">
                    {formatCLP(item.value)}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {formatPercent(item.percentShare)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. AreaChart Doble — Flujo Financiero Mensual Planificado vs. Ejecutado */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
              Flujo Financiero: Planificado vs. Ejecutado
            </h2>
            {totalPaidInView === 0 && (
              <p className="mt-0.5 text-xs text-[#B45309]">
                Pagos en $ 0 · Curva proyectada desde Presupuesto y Flujo Aprobado
              </p>
            )}
          </div>

          <div className="flex items-center rounded-lg bg-[#F1F5F9] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFlowMode('acumulado')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                flowMode === 'acumulado'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Acumulado
            </button>
            <button
              type="button"
              onClick={() => setFlowMode('mensual')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                flowMode === 'mensual'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Mensual
            </button>
          </div>
        </div>

        <div className="h-[290px] w-full">
          {cashflowChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={cashflowChartData}
                margin={{ top: 8, right: 12, left: 6, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="planAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E3A8A" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#1E3A8A" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="execAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCLPCompact(Number(v))}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                />
                <Tooltip content={<ClpTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="plainline" />
                <Area
                  type="monotone"
                  dataKey="Planificado"
                  name="Flujo Aprobado"
                  stroke="#1E3A8A"
                  strokeWidth={2.2}
                  fill="url(#planAreaGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="Ejecutado"
                  name="Pagado Real"
                  stroke="#10B981"
                  strokeWidth={2.2}
                  fill="url(#execAreaGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
              Sin flujo financiero disponible.
            </div>
          )}
        </div>
      </section>

      {/* 4. Horizontal BarChart — Top Compromisos y Saldo por Componente */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
            Top Componentes: Comprometido vs. Saldo
          </h2>
          <span className="text-xs text-[#64748B]">Top {componentBarsData.length}</span>
        </div>

        <div className="h-[290px] w-full">
          {componentBarsData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={componentBarsData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                barCategoryGap="24%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatCLPCompact(Number(v))}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fill: '#334155', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ComponentBarTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="square" />
                <Bar
                  dataKey="Comprometido"
                  stackId="comp"
                  fill="#1E3A8A"
                  radius={[0, 0, 0, 0]}
                  barSize={18}
                />
                <Bar
                  dataKey="Saldo Disponible"
                  stackId="comp"
                  fill="#CBD5E1"
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
              Sin componentes presupuestarios cargados.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
