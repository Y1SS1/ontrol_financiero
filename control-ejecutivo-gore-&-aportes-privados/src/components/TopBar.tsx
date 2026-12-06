import { Upload, X } from 'lucide-react';
import type { ActiveViewId, ProjectData } from '../types/project';
import { getTrafficLightConfig } from '../utils/formatters';

interface TopBarProps {
  projects: ProjectData[];
  activeView: ActiveViewId;
  onSelectView: (viewId: ActiveViewId) => void;
  onRemoveProject: (projectId: string) => void;
  onOpenUploadModal: () => void;
}

export function TopBar({
  projects,
  activeView,
  onSelectView,
  onRemoveProject,
  onOpenUploadModal,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Institutional brand wordmark (single line) */}
        <button
          type="button"
          onClick={() => onSelectView('consolidated')}
          className="flex shrink-0 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0F172A] text-xs font-bold tracking-tight text-white"
          >
            CF
          </span>
          <span className="whitespace-nowrap font-['Plus_Jakarta_Sans'] text-base font-bold tracking-tight text-[#0F172A]">
            Control Financiero GORE
          </span>
        </button>

        {/* Zone 2: View selector (Consolidated + Individual loaded projects) */}
        {projects.length > 0 ? (
          <nav
            aria-label="Selector de vista de proyectos"
            className="clean-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1"
          >
            <button
              type="button"
              onClick={() => onSelectView('consolidated')}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                activeView === 'consolidated'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              Vista Consolidada (Todos los Proyectos)
            </button>

            <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-[#E2E8F0]" />

            {projects.map((project) => {
              const isActive = activeView === project.id;
              const tl = getTrafficLightConfig(project.resumenFinanciero.semaforoFinanciero);
              return (
                <div
                  key={project.id}
                  className={`group flex shrink-0 items-center rounded-md transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectView(project.id)}
                    title={project.name}
                    className="flex items-center gap-2 whitespace-nowrap py-1.5 pl-3 pr-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isActive ? 'ring-2 ring-white/50' : ''
                      } ${tl.dotClass}`}
                    />
                    <span className="max-w-[150px] truncate">{project.shortName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveProject(project.id);
                    }}
                    aria-label={`Quitar proyecto ${project.name}`}
                    className={`mr-1 rounded p-1 transition-colors ${
                      isActive
                        ? 'text-white/70 hover:bg-white/15 hover:text-white'
                        : 'text-[#94A3B8] hover:bg-[#E2E8F0] hover:text-[#0F172A]'
                    }`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </nav>
        ) : (
          <div className="hidden flex-1 md:block" />
        )}

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#172554] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
          >
            <Upload className="h-4 w-4" />
            <span>Cargar Excel</span>
          </button>
        </div>
      </div>
    </header>
  );
}
