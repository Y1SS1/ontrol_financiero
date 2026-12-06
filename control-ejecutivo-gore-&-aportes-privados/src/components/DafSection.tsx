import { useMemo, useState } from 'react';
import { Search, Download, ChevronDown, ChevronUp } from 'lucide-react';
import type { DafCommitment, DafPaymentDocument, FundingSource } from '../types/project';
import { formatCLP, formatShortDate } from '../utils/formatters';
import { TrafficLightIndicator } from './TrafficLightIndicator';

interface DafSectionProps {
  commitments: DafCommitment[];
  payments: DafPaymentDocument[];
  showProjectColumn: boolean;
}

type DafViewMode = 'both' | 'commitments' | 'payments';

export function DafSection({
  commitments,
  payments,
  showProjectColumn,
}: DafSectionProps) {
  const [viewMode, setViewMode] = useState<DafViewMode>('both');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'Todas' | FundingSource>('Todas');
  const [isT1Collapsed, setIsT1Collapsed] = useState(false);
  const [isT2Collapsed, setIsT2Collapsed] = useState(false);

  const filteredCommitments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return commitments.filter((c) => {
      if (sourceFilter !== 'Todas' && c.fuente !== sourceFilter) return false;
      if (!q) return true;
      return (
        c.codigo.toLowerCase().includes(q) ||
        c.proveedor.toLowerCase().includes(q) ||
        c.componente.toLowerCase().includes(q) ||
        c.resolucionOc.toLowerCase().includes(q) ||
        c.projectName.toLowerCase().includes(q)
      );
    });
  }, [commitments, search, sourceFilter]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (sourceFilter !== 'Todas' && p.fuente !== sourceFilter) return false;
      if (!q) return true;
      return (
        p.idRegistro.toLowerCase().includes(q) ||
        p.numeroDocumento.toLowerCase().includes(q) ||
        p.proveedor.toLowerCase().includes(q) ||
        p.componente.toLowerCase().includes(q) ||
        p.codigoCompromiso.toLowerCase().includes(q) ||
        p.projectName.toLowerCase().includes(q)
      );
    });
  }, [payments, search, sourceFilter]);

  const totalComprometido = filteredCommitments.reduce((acc, c) => acc + c.montoComprometido, 0);
  const totalPagadoT1 = filteredCommitments.reduce((acc, c) => acc + c.montoPagado, 0);
  const totalSaldoT1 = filteredCommitments.reduce((acc, c) => acc + c.saldoCompromiso, 0);
  const totalPagadoT2 = filteredPayments.reduce((acc, p) => acc + p.monto, 0);

  const exportDafCsv = (table: 't1' | 't2') => {
    if (table === 't1') {
      const headers = [
        'Proyecto',
        'Fila Excel',
        'Código',
        'Fecha',
        'Componente',
        'Proveedor',
        'Resolución / OC',
        'Fuente',
        'Monto Comprometido',
        'Monto Pagado',
        'Saldo Compromiso',
        'Estado',
      ];
      const rows = filteredCommitments.map((c) => [
        c.projectName,
        c.sourceRow,
        c.codigo,
        formatShortDate(c.fecha),
        c.componente,
        c.proveedor,
        c.resolucionOc,
        c.fuente,
        c.montoComprometido,
        c.montoPagado,
        c.saldoCompromiso,
        c.estado,
      ]);
      downloadCsv('daf_tabla1_compromisos.csv', headers, rows);
    } else {
      const headers = [
        'Proyecto',
        'Fila Excel',
        'ID Registro',
        'Tipo Documento',
        'N° Documento',
        'Proveedor',
        'Componente',
        'Código Compromiso',
        'Fecha Emisión',
        'Fecha Pago',
        'Fuente',
        'Monto',
        'Estado Pago',
      ];
      const rows = filteredPayments.map((p) => [
        p.projectName,
        p.sourceRow,
        p.idRegistro,
        p.tipoDocumento,
        p.numeroDocumento,
        p.proveedor,
        p.componente,
        p.codigoCompromiso,
        formatShortDate(p.fechaEmision),
        formatShortDate(p.fechaPago),
        p.fuente,
        p.monto,
        p.estadoPago,
      ]);
      downloadCsv('daf_tabla2_documentos_pagos.csv', headers, rows);
    }
  };

  return (
    <div className="space-y-6">
      {/* Shared DAF Filter Bar + Reconciliation Strip */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
              Seguimiento y Documentos DAF
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Tabla 1: Compromisos (lectura hasta fila 205) · Tabla 2: Documentos y pagos (encabezado ID registro ~fila 214)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar ID registro, OC, factura o proveedor..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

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

            <div className="flex items-center rounded-lg bg-[#F1F5F9] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('both')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewMode === 'both'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Ambas Tablas
              </button>
              <button
                type="button"
                onClick={() => setViewMode('commitments')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewMode === 'commitments'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Tabla 1 ({filteredCommitments.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('payments')}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewMode === 'payments'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Tabla 2 ({filteredPayments.length})
              </button>
            </div>
          </div>
        </div>

        {/* Reconciliation summary line */}
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#F1F5F9] pt-4 text-xs sm:grid-cols-4">
          <div>
            <p className="text-[#64748B]">Comprometido Tabla 1</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#0F172A] tabular-nums">
              {formatCLP(totalComprometido)}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Pagado s/ Compromisos (T1)</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#047857] tabular-nums">
              {formatCLP(totalPagadoT1)}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Saldo por Pagar Compromisos</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#B45309] tabular-nums">
              {formatCLP(totalSaldoT1)}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Documentos y Pagos (T2)</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#1E3A8A] tabular-nums">
              {formatCLP(totalPagadoT2)}
            </p>
          </div>
        </div>
      </div>

      {/* TABLA 1: COMPROMISOS (hasta fila 205) */}
      {(viewMode === 'both' || viewMode === 'commitments') && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-5 py-4 ${
              isT1Collapsed ? '' : 'border-b border-[#E2E8F0]'
            }`}
          >
            <div>
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#0F172A]">
                Tabla 1 · Compromisos Presupuestarios DAF
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Rango de extracción: filas ≤ 205 · {filteredCommitments.length} compromiso
                {filteredCommitments.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!isT1Collapsed && (
                <button
                  type="button"
                  onClick={() => exportDafCsv('t1')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Exportar Tabla 1</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsT1Collapsed((prev) => !prev)}
                aria-expanded={!isT1Collapsed}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                {isT1Collapsed ? (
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

          {!isT1Collapsed && (
          <div className="clean-scroll overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-3 pl-5 pr-3">Código / Fila</th>
                  {showProjectColumn && <th className="px-3 py-3">Proyecto</th>}
                  <th className="px-3 py-3">Proveedor / Resolución OC</th>
                  <th className="px-3 py-3">Componente</th>
                  <th className="px-3 py-3">Fecha</th>
                  <th className="px-3 py-3">Fuente</th>
                  <th className="px-3 py-3 text-right">Comprometido</th>
                  <th className="px-3 py-3 text-right">Pagado</th>
                  <th className="px-3 py-3 text-right">Saldo</th>
                  <th className="py-3 pl-3 pr-5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredCommitments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={showProjectColumn ? 10 : 9}
                      className="px-6 py-8 text-center text-sm text-[#64748B]"
                    >
                      Sin registros de compromisos DAF disponibles para los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  filteredCommitments.map((c) => (
                    <tr key={c.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap py-3 pl-5 pr-3 align-top">
                        <p className="font-mono text-xs font-semibold text-[#1E3A8A]">{c.codigo}</p>
                        <p className="text-[11px] text-[#94A3B8]">Fila {c.sourceRow}</p>
                      </td>
                      {showProjectColumn && (
                        <td className="px-3 py-3 align-top text-xs text-[#475569]">
                          {c.projectName}
                        </td>
                      )}
                      <td className="px-3 py-3 align-top">
                        <p className="text-xs font-medium text-[#0F172A]">{c.proveedor}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                          {c.resolucionOc}
                        </p>
                      </td>
                      <td className="max-w-[200px] px-3 py-3 align-top text-xs text-[#334155]">
                        {c.componente}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 align-top font-mono text-xs text-[#475569] tabular-nums">
                        {formatShortDate(c.fecha)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 align-top text-xs font-medium text-[#334155]">
                        {c.fuente}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right align-top font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                        {formatCLP(c.montoComprometido)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right align-top font-mono text-xs text-[#047857] tabular-nums">
                        {formatCLP(c.montoPagado)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right align-top font-mono text-xs text-[#475569] tabular-nums">
                        {formatCLP(c.saldoCompromiso)}
                      </td>
                      <td className="whitespace-nowrap py-3 pl-3 pr-5 align-top">
                        <TrafficLightIndicator status={c.semaforo} label={c.estado} compact />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </section>
      )}

      {/* TABLA 2: DOCUMENTOS Y PAGOS (encabezado 'ID registro' ~fila 214) */}
      {(viewMode === 'both' || viewMode === 'payments') && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-5 py-4 ${
              isT2Collapsed ? '' : 'border-b border-[#E2E8F0]'
            }`}
          >
            <div>
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#0F172A]">
                Tabla 2 · Documentos y Pagos DAF (ID registro)
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Extracción desde encabezado ID registro (~fila 214) · {filteredPayments.length}{' '}
                documento{filteredPayments.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!isT2Collapsed && (
                <button
                  type="button"
                  onClick={() => exportDafCsv('t2')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Exportar Tabla 2</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsT2Collapsed((prev) => !prev)}
                aria-expanded={!isT2Collapsed}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                {isT2Collapsed ? (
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

          {!isT2Collapsed && (
          <div className="clean-scroll overflow-x-auto">
            <table className="w-full min-w-[1020px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-3 pl-5 pr-3">ID Registro / Fila</th>
                  {showProjectColumn && <th className="px-3 py-3">Proyecto</th>}
                  <th className="px-3 py-3">Documento</th>
                  <th className="px-3 py-3">Proveedor / Compromiso</th>
                  <th className="px-3 py-3">Emisión</th>
                  <th className="px-3 py-3">Fecha Pago</th>
                  <th className="px-3 py-3">Fuente</th>
                  <th className="px-3 py-3 text-right">Monto Pagado</th>
                  <th className="py-3 pl-3 pr-5">Estado Pago</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={showProjectColumn ? 9 : 8}
                      className="px-6 py-8 text-center text-sm text-[#64748B]"
                    >
                      Sin documentos de pago DAF detectados para los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((doc) => (
                    <tr key={doc.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap py-3 pl-5 pr-3 align-top">
                        <p className="font-mono text-xs font-semibold text-[#0F172A]">
                          {doc.idRegistro}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">Fila {doc.sourceRow}</p>
                      </td>
                      {showProjectColumn && (
                        <td className="px-3 py-3 align-top text-xs text-[#475569]">
                          {doc.projectName}
                        </td>
                      )}
                      <td className="px-3 py-3 align-top">
                        <p className="text-xs font-medium text-[#0F172A]">{doc.tipoDocumento}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          N° {doc.numeroDocumento}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <p className="text-xs font-medium text-[#0F172A]">{doc.proveedor}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {doc.codigoCompromiso} · {doc.componente}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 align-top font-mono text-xs text-[#64748B] tabular-nums">
                        {formatShortDate(doc.fechaEmision)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 align-top font-mono text-xs font-medium text-[#0F172A] tabular-nums">
                        {formatShortDate(doc.fechaPago)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 align-top text-xs font-medium text-[#334155]">
                        {doc.fuente}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right align-top font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                        {formatCLP(doc.monto)}
                      </td>
                      <td className="whitespace-nowrap py-3 pl-3 pr-5 align-top">
                        <TrafficLightIndicator
                          status={doc.semaforo}
                          label={doc.estadoPago}
                          compact
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </section>
      )}
    </div>
  );
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
