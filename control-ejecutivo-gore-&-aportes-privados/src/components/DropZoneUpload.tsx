import { useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import {
  FileSpreadsheet,
  UploadCloud,
  AlertCircle,
  Download,
  Trash2,
  Database,
  Loader2,
} from 'lucide-react';
import type { ProjectData } from '../types/project';
import { downloadSampleExcelTemplate } from '../services/excelParser';
import { getSampleProjects } from '../data/sampleProjects';
import { formatCLP } from '../utils/formatters';

interface DropZoneUploadProps {
  onFilesSelected: (files: File[]) => Promise<void>;
  onLoadSampleData: () => void;
  loadedProjects: ProjectData[];
  onRemoveProject?: (projectId: string) => void;
  onClearAll?: () => void;
  isParsing: boolean;
  parseError: string | null;
  mode?: 'landing' | 'modal';
}

export function DropZoneUpload({
  onFilesSelected,
  onLoadSampleData,
  loadedProjects,
  onRemoveProject,
  onClearAll,
  isParsing,
  parseError,
  mode = 'landing',
}: DropZoneUploadProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const droppedFiles = Array.from(e.dataTransfer.files).filter((file) =>
      /\.(xlsx|xls)$/i.test(file.name)
    );
    if (droppedFiles.length > 0) {
      await onFilesSelected(droppedFiles);
    }
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    if (selected.length > 0) {
      await onFilesSelected(selected);
    }
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleDownloadTemplate = (index: 0 | 1) => {
    const samples = getSampleProjects();
    if (samples[index]) {
      downloadSampleExcelTemplate(samples[index]);
    }
  };

  return (
    <div className={mode === 'landing' ? 'mx-auto max-w-4xl py-8' : 'space-y-6'}>
      {mode === 'landing' && (
        <div className="mb-8 text-center">
          <p className="text-xs font-medium text-[#475569]">
            Control Financiero y Técnico · GORE &amp; Aportes Privados
          </p>
          <h1 className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            Panel Ejecutivo de Portafolio de Proyectos
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-[#475569]">
            Carga uno o varios archivos Excel (.xlsx) directamente en el navegador para consolidar presupuestos,
            ejecución financiera, indicadores técnicos y seguimiento DAF sin subir datos a servidores externos.
          </p>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed bg-white p-8 text-center transition-colors duration-150 ${
          isDragOver
            ? 'border-[#1E3A8A] bg-[#EFF6FF]/60'
            : 'border-[#CBD5E1] hover:border-[#94A3B8]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls"
          multiple
          onChange={handleFileInputChange}
          className="hidden"
          aria-label="Seleccionar archivos Excel de proyectos"
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#1E3A8A]">
          {isParsing ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <UploadCloud className="h-6 w-6" />
          )}
        </div>

        <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#0F172A]">
          {isParsing
            ? 'Procesando hojas y detectando estructura...'
            : 'Arrastra aquí tus archivos Excel (.xlsx) de proyectos'}
        </h2>

        <p className="mx-auto mt-1.5 max-w-xl text-sm text-[#64748B]">
          Compatible con carga múltiple simultánea (Revitalización de Barrios, Red de Refugios Climáticos, ENVIS RM 2028)
          y detección automática de encabezados en fila 5 y tablas DAF.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isParsing}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Seleccionar archivos .xlsx</span>
          </button>

          <button
            type="button"
            disabled={isParsing}
            onClick={onLoadSampleData}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            <Database className="h-4 w-4 text-[#1E3A8A]" />
            <span>Cargar datos de ejemplo</span>
          </button>
        </div>

        {parseError && (
          <div
            role="alert"
            className="mx-auto mt-5 flex max-w-xl items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-left text-sm text-[#B91C1C]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}
      </div>

      {/* Supported Excel Structures & Template Download */}
      <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Reglas de lectura automática soportadas
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Procesamiento 100% local en el navegador mediante SheetJS
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadTemplate(0)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Plantilla Numerada (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadTemplate(1)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Plantilla Estándar (.xlsx)</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-6 text-sm sm:grid-cols-3">
          <div>
            <p className="font-medium text-[#0F172A]">1. Encabezados dinámicos</p>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              Detecta automáticamente la fila real de títulos (habitualmente fila 5) buscando{' '}
              <span className="font-mono text-[#334155]">Componente</span>,{' '}
              <span className="font-mono text-[#334155]">Código servicio</span> o{' '}
              <span className="font-mono text-[#334155]">Nivel</span>.
            </p>
          </div>
          <div>
            <p className="font-medium text-[#0F172A]">2. Doble estructura de hojas</p>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              Lee tanto <span className="font-mono text-[#334155]">Resumen / PPTO / Indicadores ficha</span> como{' '}
              <span className="font-mono text-[#334155]">2 Control servicios / 3 Resumen y alertas / 10 Avance</span>.
            </p>
          </div>
          <div>
            <p className="font-medium text-[#0F172A]">3. Seguimiento y Documentos DAF</p>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              Extrae Tabla 1 (Compromisos) estrictamente hasta la fila 205 y busca{' '}
              <span className="font-mono text-[#334155]">ID registro</span> (~fila 214) para Tabla 2 (Pagos).
            </p>
          </div>
        </div>
      </div>

      {/* Currently Loaded Workbooks (shown in modal when projects exist) */}
      {mode === 'modal' && loadedProjects.length > 0 && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Proyectos cargados ({loadedProjects.length})
            </h3>
            {onClearAll && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-medium text-[#B91C1C] transition-colors hover:text-[#991B1B]"
              >
                Limpiar portafolio
              </button>
            )}
          </div>
          <ul className="divide-y divide-[#E2E8F0]">
            {loadedProjects.map((proj) => (
              <li
                key={proj.id}
                className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#0F172A]">{proj.name}</p>
                  <p className="mt-0.5 truncate text-xs text-[#64748B]">
                    {proj.fileName} · Estructura{' '}
                    {proj.estructura === 'numerada' ? 'Numerada' : 'Estándar'} ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatCLP(proj.resumenFinanciero.presupuestoTotal)}
                    </span>
                  </p>
                </div>
                {onRemoveProject && (
                  <button
                    type="button"
                    onClick={() => onRemoveProject(proj.id)}
                    aria-label={`Eliminar ${proj.name}`}
                    className="rounded-md p-1.5 text-[#64748B] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
