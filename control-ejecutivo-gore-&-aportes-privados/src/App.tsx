import { useMemo, useState } from 'react';
import { X, FileSpreadsheet, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import type { ActiveViewId, ProjectData, WorkspaceTab } from './types/project';
import { parseExcelFile } from './services/excelParser';
import { getSampleProjects } from './data/sampleProjects';
import { computeTrafficLight, getTrafficLightConfig } from './utils/formatters';
import { TopBar } from './components/TopBar';
import { DropZoneUpload } from './components/DropZoneUpload';
import { KpiGrid, type ConsolidatedMetrics } from './components/KpiGrid';
import { ExecutiveCharts } from './components/ExecutiveCharts';
import { PortfolioComparisonTable } from './components/PortfolioComparisonTable';
import { BudgetTable } from './components/BudgetTable';
import { DafSection } from './components/DafSection';
import { TechnicalIndicatorsSection } from './components/TechnicalIndicatorsSection';
import { TrafficLightIndicator } from './components/TrafficLightIndicator';

export default function App() {
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [activeView, setActiveView] = useState<ActiveViewId>('consolidated');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('resumen');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isPriorityAlertsCollapsed, setIsPriorityAlertsCollapsed] = useState(true);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleFilesSelected = async (files: File[]) => {
    setIsParsing(true);
    setParseError(null);
    const parsedBatch: ProjectData[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const parsed = await parseExcelFile(file);
        parsedBatch.push(parsed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Formato no reconocido';
        errors.push(`${file.name}: ${msg}`);
      }
    }

    if (parsedBatch.length > 0) {
      setProjects((prev) => {
        // Replace sample-only projects if user uploads their first real Excel files, or append to existing real ones
        const base = prev.every((p) => p.isSample) ? [] : prev;
        return [...base, ...parsedBatch];
      });
      if (parsedBatch.length === 1 && projects.length === 0) {
        setActiveView(parsedBatch[0].id);
      } else {
        setActiveView('consolidated');
      }
      setIsUploadModalOpen(false);
    }

    if (errors.length > 0) {
      setParseError(`No se pudieron procesar algunos archivos: ${errors.join(' | ')}`);
    }

    setIsParsing(false);
  };

  const handleLoadSampleData = () => {
    setParseError(null);
    const samples = getSampleProjects();
    setProjects(samples);
    setActiveView('consolidated');
    setWorkspaceTab('resumen');
    setIsUploadModalOpen(false);
  };

  const handleRemoveProject = (projectId: string) => {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== projectId);
      if (activeView === projectId) {
        setActiveView('consolidated');
      }
      return next;
    });
  };

  const handleClearAll = () => {
    setProjects([]);
    setActiveView('consolidated');
    setWorkspaceTab('resumen');
    setIsUploadModalOpen(false);
  };

  const isConsolidated = activeView === 'consolidated';

  const visibleProjects = useMemo(() => {
    if (isConsolidated) return projects;
    const found = projects.find((p) => p.id === activeView);
    return found ? [found] : projects;
  }, [projects, activeView, isConsolidated]);

  const activeProject = !isConsolidated ? visibleProjects[0] || null : null;

  // Aggregated datasets for current view
  const allBudgetLines = useMemo(
    () => visibleProjects.flatMap((p) => p.budgetLines),
    [visibleProjects]
  );
  const allCommitments = useMemo(
    () => visibleProjects.flatMap((p) => p.dafCommitments),
    [visibleProjects]
  );
  const allPayments = useMemo(
    () => visibleProjects.flatMap((p) => p.dafPayments),
    [visibleProjects]
  );
  const allIndicators = useMemo(
    () => visibleProjects.flatMap((p) => p.technicalIndicators),
    [visibleProjects]
  );
  const allAlerts = useMemo(
    () => visibleProjects.flatMap((p) => p.alerts),
    [visibleProjects]
  );

  const metrics: ConsolidatedMetrics = useMemo(() => {
    const presupuestoTotal = visibleProjects.reduce(
      (acc, p) => acc + p.resumenFinanciero.presupuestoTotal,
      0
    );
    const presupuestoGore = visibleProjects.reduce(
      (acc, p) => acc + p.resumenFinanciero.presupuestoGore,
      0
    );
    const presupuestoPrivado = visibleProjects.reduce(
      (acc, p) => acc + p.resumenFinanciero.presupuestoPrivado,
      0
    );
    const comprometido = visibleProjects.reduce(
      (acc, p) => acc + p.resumenFinanciero.comprometido,
      0
    );
    const ejecutadoPagado = visibleProjects.reduce(
      (acc, p) => acc + p.resumenFinanciero.ejecutadoPagado,
      0
    );
    const saldoDisponible = visibleProjects.reduce(
      (acc, p) => acc + p.resumenFinanciero.saldoDisponible,
      0
    );

    const porcentajeComprometido =
      presupuestoTotal > 0 ? Number(((comprometido / presupuestoTotal) * 100).toFixed(1)) : 0;
    const porcentajeEjecucion =
      presupuestoTotal > 0 ? Number(((ejecutadoPagado / presupuestoTotal) * 100).toFixed(1)) : 0;

    const avanceTecnicoPromedio =
      visibleProjects.length > 0
        ? Number(
            (
              visibleProjects.reduce(
                (acc, p) => acc + p.resumenFinanciero.avanceTecnicoPromedio,
                0
              ) / visibleProjects.length
            ).toFixed(1)
          )
        : 0;

    const totalAlertasCriticas = allAlerts.filter((a) => a.severidad === 'rojo').length;

    return {
      presupuestoTotal,
      presupuestoGore,
      presupuestoPrivado,
      comprometido,
      ejecutadoPagado,
      saldoDisponible,
      porcentajeComprometido,
      porcentajeEjecucion,
      avanceTecnicoPromedio,
      semaforoFinanciero: computeTrafficLight(porcentajeEjecucion),
      semaforoTecnico: computeTrafficLight(avanceTecnicoPromedio),
      totalAlertasCriticas,
    };
  }, [visibleProjects, allAlerts]);

  const criticalAlertsPreview = useMemo(
    () => allAlerts.filter((a) => a.severidad === 'rojo' || a.severidad === 'ambar').slice(0, 3),
    [allAlerts]
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        projects={projects}
        activeView={activeView}
        onSelectView={setActiveView}
        onRemoveProject={handleRemoveProject}
        onOpenUploadModal={() => {
          setParseError(null);
          setIsUploadModalOpen(true);
        }}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {projects.length === 0 ? (
          <DropZoneUpload
            mode="landing"
            onFilesSelected={handleFilesSelected}
            onLoadSampleData={handleLoadSampleData}
            loadedProjects={projects}
            isParsing={isParsing}
            parseError={parseError}
          />
        ) : (
          <div className="space-y-6">
            {/* Contextual View Header & Section Tabs */}
            <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-end">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span>{isConsolidated ? 'Portafolio Consolidado' : activeProject?.codigoBip}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isConsolidated
                      ? `${projects.length} proyectos`
                      : activeProject?.estructura === 'numerada'
                        ? 'Formato Numerado'
                        : 'Formato Estándar'}
                  </span>
                  {activeProject && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Corte {activeProject.fechaCorte}</span>
                    </>
                  )}
                </div>
                <h1 className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#0F172A]">
                  {isConsolidated
                    ? 'Vista Consolidada (Todos los Proyectos)'
                    : activeProject?.name}
                </h1>
              </div>

              {/* Workspace Sub-Navigation */}
              <div
                role="tablist"
                aria-label="Secciones del panel de control"
                className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#E2E8F0]/70 p-1"
              >
                {(
                  [
                    { id: 'resumen', label: 'Resumen Ejecutivo' },
                    { id: 'presupuesto', label: `Presupuesto y Servicios (${allBudgetLines.length})` },
                    {
                      id: 'daf',
                      label: `Seguimiento DAF (${allCommitments.length + allPayments.length})`,
                    },
                    {
                      id: 'tecnico',
                      label: `Avance Técnico y Alertas (${allIndicators.length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={workspaceTab === tab.id}
                    type="button"
                    onClick={() => setWorkspaceTab(tab.id)}
                    className={`shrink-0 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                      workspaceTab === tab.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Executive KPI Strip (Always visible for immediate financial context) */}
            <KpiGrid metrics={metrics} />

            {/* Parsed Sheets Traceability Bar (only on individual project view) */}
            {activeProject && activeProject.parsedSheets.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-[#475569]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A]">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#1E3A8A]" />
                  <span>{activeProject.fileName}</span>
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
                {activeProject.parsedSheets
                  .filter((s) => s.role !== 'otra')
                  .map((s) => (
                    <span key={s.sheetName} className="whitespace-nowrap">
                      <span className="font-medium text-[#334155]">{s.sheetName}</span>
                      <span className="text-[#64748B]">
                        {' '}
                        (fila {s.headerRowDetected ?? '—'} · {s.recordsExtracted} reg.)
                      </span>
                    </span>
                  ))}
              </div>
            )}

            {/* Main Workspace Section */}
            {workspaceTab === 'resumen' && (
              <div className="space-y-6">
                <ExecutiveCharts projects={visibleProjects} isConsolidated={isConsolidated} />

                {isConsolidated && (
                  <PortfolioComparisonTable
                    projects={projects}
                    onSelectProject={(projectId) => setActiveView(projectId)}
                  />
                )}

                {/* Executive Alerts Highlights */}
                {criticalAlertsPreview.length > 0 && (
                  <section className="rounded-xl border border-[#E2E8F0] bg-white">
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 px-6 py-4 ${
                        isPriorityAlertsCollapsed ? '' : 'border-b border-[#E2E8F0]'
                      }`}
                    >
                      <div>
                        <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#0F172A]">
                          Alertas Prioritarias ({allAlerts.length})
                        </h2>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setWorkspaceTab('tecnico')}
                          className="text-xs font-medium text-[#1E3A8A] transition-colors hover:text-[#0F172A]"
                        >
                          Ver todas ({allAlerts.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsPriorityAlertsCollapsed((prev) => !prev)}
                          aria-expanded={!isPriorityAlertsCollapsed}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                        >
                          {isPriorityAlertsCollapsed ? (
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
                    {!isPriorityAlertsCollapsed && (
                      <ul className="divide-y divide-[#E2E8F0]">
                        {criticalAlertsPreview.map((alert) => {
                          const cfg = getTrafficLightConfig(alert.severidad);
                          return (
                            <li
                              key={alert.id}
                              className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex items-start gap-3">
                                <AlertTriangle
                                  className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.textClass}`}
                                />
                                <div>
                                  <p className="text-sm font-medium text-[#0F172A]">
                                    {alert.descripcion}
                                  </p>
                                  <p className="mt-0.5 text-xs text-[#64748B]">
                                    {alert.projectName} · {alert.componente} · {alert.tipo}
                                  </p>
                                </div>
                              </div>
                              <TrafficLightIndicator
                                status={alert.severidad}
                                label={alert.severidad === 'rojo' ? 'Alerta crítica' : 'En observación'}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            )}

            {workspaceTab === 'presupuesto' && (
              <BudgetTable lines={allBudgetLines} showProjectColumn={isConsolidated} />
            )}

            {workspaceTab === 'daf' && (
              <DafSection
                commitments={allCommitments}
                payments={allPayments}
                showProjectColumn={isConsolidated}
              />
            )}

            {workspaceTab === 'tecnico' && (
              <TechnicalIndicatorsSection
                indicators={allIndicators}
                alerts={allAlerts}
                showProjectColumn={isConsolidated}
              />
            )}
          </div>
        )}
      </main>

      {/* Upload & Portfolio Manager Modal */}
      {isUploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-[1px]"
          onClick={() => setIsUploadModalOpen(false)}
        >
          <div
            className="clean-scroll max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2
                  id="upload-modal-title"
                  className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#0F172A]"
                >
                  Cargar y Gestionar Archivos Excel (.xlsx)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Agrega múltiples proyectos simultáneamente o recarga el portafolio de ejemplo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                aria-label="Cerrar ventana de carga"
                className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <DropZoneUpload
              mode="modal"
              onFilesSelected={handleFilesSelected}
              onLoadSampleData={handleLoadSampleData}
              loadedProjects={projects}
              onRemoveProject={handleRemoveProject}
              onClearAll={handleClearAll}
              isParsing={isParsing}
              parseError={parseError}
            />
          </div>
        </div>
      )}
    </div>
  );
}
