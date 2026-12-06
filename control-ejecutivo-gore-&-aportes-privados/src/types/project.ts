export type TrafficLightStatus = 'verde' | 'ambar' | 'rojo';

export type FundingSource = 'GORE' | 'Privado' | 'Mixto';

export type CostItemCategory =
  | 'Operación'
  | 'RRHH'
  | 'Difusión'
  | 'Gastos Administrativos';

export type WorkbookStructureType = 'estandar' | 'numerada';

export interface FundingOriginEntry {
  name: string;
  category: 'GORE' | 'Privado';
  amount: number;
}

export interface MonthlyCashflowPoint {
  label: string;
  monthKey?: string;
  planificado: number;
  planificadoAcumulado: number;
  ejecutado: number;
  ejecutadoAcumulado: number;
}

export interface BudgetLine {
  id: string;
  projectId: string;
  projectName: string;
  codigoServicio: string;
  componente: string;
  nivel: string;
  itemCargo: CostItemCategory;
  descripcion: string;
  fuente: FundingSource;
  entidadFinanciera?: string;
  proveedor?: string;
  presupuestoVigente: number;
  presupuestoGore: number;
  presupuestoPrivado: number;
  comprometido: number;
  ejecutado: number;
  saldo: number;
  porcentajeEjecucion: number;
  estado: string;
  semaforo: TrafficLightStatus;
}

export interface DafCommitment {
  id: string;
  projectId: string;
  projectName: string;
  codigo: string;
  fecha: string;
  componente: string;
  proveedor: string;
  resolucionOc: string;
  fuente: FundingSource;
  montoComprometido: number;
  montoPagado: number;
  saldoCompromiso: number;
  estado: string;
  semaforo: TrafficLightStatus;
  sourceRow: number;
}

export interface DafPaymentDocument {
  id: string;
  projectId: string;
  projectName: string;
  idRegistro: string;
  tipoDocumento: string;
  numeroDocumento: string;
  proveedor: string;
  componente: string;
  codigoCompromiso: string;
  fechaEmision: string;
  fechaPago: string;
  fuente: FundingSource;
  monto: number;
  estadoPago: string;
  semaforo: TrafficLightStatus;
  sourceRow: number;
}

export interface TechnicalIndicator {
  id: string;
  projectId: string;
  projectName: string;
  codigo: string;
  componente: string;
  indicador: string;
  unidad: string;
  meta: number;
  avanceProgramado: number;
  avanceReal: number;
  porcentajeCumplimiento: number;
  brecha: number;
  responsable?: string;
  estado: string;
  semaforo: TrafficLightStatus;
}

export interface ProjectAlert {
  id: string;
  projectId: string;
  projectName: string;
  tipo: 'Financiera' | 'Técnica' | 'DAF' | 'Contractual';
  severidad: TrafficLightStatus;
  componente: string;
  descripcion: string;
  accionSugerida?: string;
  fechaLimite?: string;
}

export interface ParsedSheetSummary {
  sheetName: string;
  role: 'resumen' | 'presupuesto' | 'indicadores' | 'alertas' | 'daf' | 'flujo' | 'aportes' | 'otra';
  headerRowDetected: number | null;
  recordsExtracted: number;
  notes?: string;
}

export interface ProjectData {
  id: string;
  name: string;
  shortName: string;
  fileName: string;
  codigoBip: string;
  periodo: string;
  fechaCorte: string;
  estructura: WorkbookStructureType;
  resumenFinanciero: {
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
  };
  fundingOrigins: FundingOriginEntry[];
  monthlyCashflow: MonthlyCashflowPoint[];
  budgetLines: BudgetLine[];
  dafCommitments: DafCommitment[];
  dafPayments: DafPaymentDocument[];
  technicalIndicators: TechnicalIndicator[];
  alerts: ProjectAlert[];
  parsedSheets: ParsedSheetSummary[];
  isSample?: boolean;
}

export type ActiveViewId = 'consolidated' | string;
export type WorkspaceTab = 'resumen' | 'presupuesto' | 'daf' | 'tecnico';
