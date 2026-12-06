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

  const isLanding = mode === 'landing';

  return (
    <div
      className={
        isLanding
          ? 'mx-auto flex min-h-[calc(100dvh-6.25rem)] w-full flex-col justify-center gap-5'
          : 'space-y-3'
      }
    >
      {isLanding && (
        <div className="shrink-0 text-center">
          <p className="text-xs font-medium text-[#475569]">
            Control Financiero y Técnico · GORE &amp; Aportes Privados
          </p>
          <h1 className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Panel Ejecutivo de Portafolio de Proyectos
          </h1>
          <p className="mx-auto mt-1.5 max-w-3xl text-sm leading-relaxed text-[#475569]">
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
        className={`rounded-xl border-2 border-dashed bg-white text-center transition-colors duration-150 ${
          isLanding
            ? 'flex max-h-[420px] flex-1 flex-col items-center justify-center px-8 py-6'
            : 'px-5 py-4'
        } ${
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

        <div
          className={`mx-auto flex items-center justify-center rounded-lg bg-[#F1F5F9] text-[#1E3A8A] ${
            isLanding ? 'h-12 w-12' : 'h-9 w-9'
          }`}
        >
          {isParsing ? (
            <Loader2 className={isLanding ? 'h-6 w-6 animate-spin' : 'h-5 w-5 animate-spin'} />
          ) : (
            <UploadCloud className={isLanding ? 'h-6 w-6' : 'h-5 w-5'} />
          )}
        </div>

        <h2
          className={`font-['Plus_Jakarta_Sans'] font-semibold text-[#0F172A] ${
            isLanding ? 'mt-3.5 text-lg sm:text-xl' : 'mt-2 text-base'
          }`}
        >
          {isParsing
            ? 'Procesando hojas y detectando estructura...'
            : 'Arrastra aquí tus archivos Excel (.xlsx) de proyectos'}
        </h2>

        <p
          className={`mx-auto text-[#64748B] ${
            isLanding
              ? 'mt-1.5 max-w-2xl text-sm leading-relaxed'
              : 'mt-1 max-w-2xl text-xs leading-snug'
          }`}
        >
          Compatible con carga múltiple simultánea (Revitalización de Barrios, Red de Refugios Climáticos, ENVIS RM 2028)
          y detección automática de encabezados en fila 5 y tablas DAF.
        </p>

        <div
          className={`flex flex-wrap items-center justify-center ${
            isLanding ? 'mt-5 gap-3' : 'mt-3 gap-2.5'
          }`}
        >
          <button
            type="button"
            disabled={isParsing}
            onClick={() => inputRef.current?.click()}
            className={`inline-flex items-center gap-2 rounded-lg bg-[#0F172A] font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60 ${
              isLanding ? 'px-5 py-2.5 text-sm' : 'px-4 py-2 text-xs sm:text-[13px]'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>Seleccionar archivos .xlsx</span>
          </button>

          <button
            type="button"
            disabled={isParsing}
            onClick={onLoadSampleData}
            className={`inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-60 ${
              isLanding ? 'px-5 py-2.5 text-sm' : 'px-4 py-2 text-xs sm:text-[13px]'
            }`}
          >
            <Database className="h-4 w-4 shrink-0 text-[#1E3A8A]" />
            <span>Cargar datos de ejemplo</span>
          </button>
        </div>

        {parseError && (
          <div
            role="alert"
            className={`mx-auto flex max-w-xl items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-left text-xs text-[#B91C1C] ${
              isLanding ? 'mt-4' : 'mt-3'
            }`}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="break-words">{parseError}</span>
          </div>
        )}
      </div>

      {/* Supported Excel Structures & Template Download */}
      <div
        className={`shrink-0 rounded-xl border border-[#E2E8F0] bg-white ${
          isLanding ? 'px-6 py-5' : 'px-5 py-3.5'
        }`}
      >
        <div
          className={`flex flex-col justify-between gap-2 border-b border-[#E2E8F0] sm:flex-row sm:items-center ${
            isLanding ? 'pb-3.5' : 'pb-2.5'
          }`}
        >
          <div>
            <h3
              className={`font-semibold text-[#0F172A] ${
                isLanding ? 'text-sm' : 'text-xs sm:text-[13px]'
              }`}
            >
              Reglas de lectura automática soportadas
            </h3>
            <p className={isLanding ? 'mt-0.5 text-xs text-[#64748B]' : 'text-[11px] text-[#64748B]'}>
              Procesamiento 100% local en el navegador mediante SheetJS
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadTemplate(0)}
              className={`inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] ${
                isLanding ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-[11px]'
              }`}
            >
              <Download className={isLanding ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'} />
              <span>Plantilla Numerada (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadTemplate(1)}
              className={`inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] ${
                isLanding ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-[11px]'
              }`}
            >
              <Download className={isLanding ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'} />
              <span>Plantilla Estándar (.xlsx)</span>
            </button>
          </div>
        </div>

        <div
          className={`grid sm:grid-cols-3 ${
            isLanding ? 'mt-4 gap-6 text-sm' : 'mt-2.5 gap-4 text-xs'
          }`}
        >
          <div>
            <p className="font-medium text-[#0F172A]">1. Encabezados dinámicos</p>
            <p
              className={`text-[#64748B] ${
                isLanding ? 'mt-1 text-xs leading-relaxed' : 'mt-0.5 text-[11px] leading-snug'
              }`}
            >
              Detecta automáticamente la fila real de títulos (habitualmente fila 5) buscando{' '}
              <span className="font-mono text-[#334155]">Componente</span>,{' '}
              <span className="font-mono text-[#334155]">Código servicio</span> o{' '}
              <span className="font-mono text-[#334155]">Nivel</span>.
            </p>
          </div>
          <div>
            <p className="font-medium text-[#0F172A]">2. Doble estructura de hojas</p>
            <p
              className={`text-[#64748B] ${
                isLanding ? 'mt-1 text-xs leading-relaxed' : 'mt-0.5 text-[11px] leading-snug'
              }`}
            >
              Lee tanto <span className="font-mono text-[#334155]">Resumen / PPTO / Indicadores ficha</span> como{' '}
              <span className="font-mono text-[#334155]">2 Control servicios / 3 Resumen y alertas / 10 Avance</span>.
            </p>
          </div>
          <div>
            <p className="font-medium text-[#0F172A]">3. Seguimiento y Documentos DAF</p>
            <p
              className={`text-[#64748B] ${
                isLanding ? 'mt-1 text-xs leading-relaxed' : 'mt-0.5 text-[11px] leading-snug'
              }`}
            >
              Extrae Tabla 1 (Compromisos) estrictamente hasta la fila 205 y busca{' '}
              <span className="font-mono text-[#334155]">ID registro</span> (~fila 214) para Tabla 2 (Pagos).
            </p>
          </div>
        </div>
      </div>

      {/* Currently Loaded Workbooks (shown in modal when projects exist) */}
      {mode === 'modal' && loadedProjects.length > 0 && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-2.5">
            <h3 className="text-xs font-semibold text-[#0F172A] sm:text-[13px]">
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
                className="flex items-center justify-between gap-3 px-4 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="break-words font-medium text-[#0F172A]">{proj.name}</p>
                  <p className="mt-0.5 break-words text-[11px] text-[#64748B]">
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
                    className="shrink-0 rounded-md p-1 text-[#64748B] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
