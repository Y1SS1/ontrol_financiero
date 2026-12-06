import * as XLSX from 'xlsx';
import type {
  BudgetLine,
  CostItemCategory,
  DafCommitment,
  DafPaymentDocument,
  FundingOriginEntry,
  FundingSource,
  MonthlyCashflowPoint,
  ParsedSheetSummary,
  ProjectAlert,
  ProjectData,
  TechnicalIndicator,
  WorkbookStructureType,
} from '../types/project';
import {
  computeTrafficLight,
  formatMonthLabel,
  getMonthKey,
  normalizeTrafficLightFromText,
} from '../utils/formatters';

type RawRow = unknown[];

const HEADER_KEYWORDS = [
  'componente',
  'codigo servicio',
  'codigo de servicio',
  'cod. servicio',
  'nivel',
  'indicador',
  'id registro',
  'item',
  'partida',
  'presupuesto',
  'compromiso',
  'proveedor',
  'alerta',
  'actividad',
  'hito',
];

const NAMED_PRIVATE_FUNDERS: { pattern: RegExp; label: string }[] = [
  { pattern: /bloomberg/i, label: 'Bloomberg Philanthropies' },
  { pattern: /balloon/i, label: 'Balloon Latam' },
  { pattern: /fondo\s+de\s+cultura|cultura/i, label: 'Fondo de Cultura' },
  { pattern: /bid|banco\s+interamericano/i, label: 'BID / Internacional' },
  { pattern: /caf\b/i, label: 'CAF' },
  { pattern: /gef\b|pnud|onu|unesco/i, label: 'Cooperación Internacional' },
  { pattern: /fundacion|corporacion/i, label: 'Fundaciones y Corporaciones' },
];

const MONTH_ABBR_TO_NUM: Record<string, string> = {
  ene: '01',
  jan: '01',
  feb: '02',
  mar: '03',
  abr: '04',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  aug: '08',
  sep: '09',
  set: '09',
  oct: '10',
  nov: '11',
  dic: '12',
  dec: '12',
};

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

function isRowEmpty(row: RawRow | undefined): boolean {
  if (!row || row.length === 0) return true;
  return row.every((cell) => {
    if (cell === null || cell === undefined) return true;
    return String(cell).trim() === '';
  });
}

function isSummaryOrTotalRow(row: RawRow): boolean {
  const firstFew = row
    .slice(0, 4)
    .map((c) => normalizeText(c))
    .join(' ');
  return (
    firstFew === 'total' ||
    firstFew.startsWith('total ') ||
    firstFew.startsWith('subtotal') ||
    firstFew.includes('total general') ||
    firstFew.includes('total proyecto') ||
    firstFew.includes('total aportes')
  );
}

/**
 * Validates that a candidate funder/institution label is a real entity name
 * and never a raw numeric amount, currency string, or subtotal label.
 */
export function isValidFunderName(raw: unknown): boolean {
  if (raw === null || raw === undefined || typeof raw === 'number') return false;
  const str = cleanString(raw);
  if (str.length < 3) return false;
  // Reject pure numbers, formatted currency amounts, or strings starting with digits
  if (/^[\s$+\-€]*\d+([.,\s]\d+)*\s*%?$/.test(str)) return false;
  if (/^[\s$+\-€]*\d/.test(str)) return false;
  // Must contain at least 3 alphabetic characters
  if (!/[a-zA-ZáéíóúñÁÉÍÓÚÑ]{3,}/.test(str)) return false;

  const norm = normalizeText(str);
  const banned = new Set([
    'total',
    'subtotal',
    'total aportes',
    'total general',
    'total privado',
    'total aportes privados',
    'total gore',
    'institucion',
    'entidad',
    'fuente',
    'origen',
    'aporte',
    'monto',
    'valor',
    'n/a',
    's/i',
    'sin informacion',
    'no aplica',
    'sin dato',
  ]);
  if (
    banned.has(norm) ||
    norm.startsWith('total ') ||
    norm.startsWith('subtotal') ||
    norm.includes('total aportes')
  ) {
    return false;
  }
  return true;
}

/**
 * Classifies a budget line into one of the 4 institutional cost categories:
 * Operación, RRHH, Difusión, or Gastos Administrativos.
 */
export function classifyCostItemCategory(
  explicitCargo: string,
  componente: string,
  nivel: string,
  descripcion: string
): CostItemCategory {
  const combined = normalizeText(`${explicitCargo} ${nivel} ${componente} ${descripcion}`);
  const explicitNorm = normalizeText(explicitCargo);

  // Priority check on explicit column first
  if (explicitNorm) {
    if (
      explicitNorm.includes('rrhh') ||
      explicitNorm.includes('recurso humano') ||
      explicitNorm.includes('recursos humanos') ||
      explicitNorm.includes('personal') ||
      explicitNorm.includes('honorario') ||
      explicitNorm.includes('remuneracion')
    ) {
      return 'RRHH';
    }
    if (
      explicitNorm.includes('difusion') ||
      explicitNorm.includes('comunicacion') ||
      explicitNorm.includes('visibilidad') ||
      explicitNorm.includes('marketing')
    ) {
      return 'Difusión';
    }
    if (
      explicitNorm.includes('administrat') ||
      explicitNorm.includes('gasto adm') ||
      explicitNorm.includes('overhead') ||
      explicitNorm.includes('gastos generales')
    ) {
      return 'Gastos Administrativos';
    }
    if (explicitNorm.includes('operacion') || explicitNorm.includes('operativo')) {
      return 'Operación';
    }
  }

  // Fallback keyword classification across component/level/description
  if (
    combined.includes('gastos administrat') ||
    combined.includes('gasto administrat') ||
    combined.includes('administracion') ||
    combined.includes('overhead') ||
    combined.includes('gastos generales') ||
    combined.includes('boleta de garantia') ||
    combined.includes('auditoria') ||
    combined.includes('pendiente de rendir') ||
    combined.includes('gestion administrativa')
  ) {
    return 'Gastos Administrativos';
  }

  if (
    combined.includes('difusion') ||
    combined.includes('comunicacion') ||
    combined.includes('visibilidad') ||
    combined.includes('campana') ||
    combined.includes('dialogo') ||
    combined.includes('participacion') ||
    combined.includes('evento') ||
    combined.includes('seminario') ||
    combined.includes('lanzamiento') ||
    combined.includes('audiovisual') ||
    combined.includes('prensa') ||
    combined.includes('gobernanza')
  ) {
    return 'Difusión';
  }

  if (
    combined.includes('rrhh') ||
    combined.includes('recursos humanos') ||
    combined.includes('personal') ||
    combined.includes('honorario') ||
    combined.includes('remuneracion') ||
    combined.includes('equipo tecnico') ||
    combined.includes('coordinacion') ||
    combined.includes('capacitacion') ||
    combined.includes('asistencia tecnica') ||
    combined.includes('asesoria') ||
    combined.includes('profesional')
  ) {
    return 'RRHH';
  }

  return 'Operación';
}

function detectNamedPrivateFunder(text: string): string | undefined {
  for (const item of NAMED_PRIVATE_FUNDERS) {
    if (item.pattern.test(text)) {
      return item.label;
    }
  }
  return undefined;
}

/**
 * Parses numeric values from Excel cells, supporting raw numbers,
 * Chilean formatted currency ("$ 499.976.540"), and percentages ("84,5%").
 */
function parseNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value === null || value === undefined) return 0;
  const raw = String(value).trim();
  if (!raw || raw === '-' || raw === '—' || raw.toLowerCase() === 'n/a') return 0;

  let cleaned = raw.replace(/[$\s%CLPclp]/g, '');
  if (!cleaned) return 0;

  const dotCount = (cleaned.match(/\./g) || []).length;
  const commaCount = (cleaned.match(/,/g) || []).length;

  if (dotCount > 0 && commaCount > 0) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (dotCount > 1) {
    cleaned = cleaned.replace(/\./g, '');
  } else if (dotCount === 1) {
    const parts = cleaned.split('.');
    if (parts[1].length === 3 && parts[0].length >= 1 && !raw.includes('%')) {
      cleaned = cleaned.replace(/\./g, '');
    }
  } else if (commaCount === 1) {
    const parts = cleaned.split(',');
    if (parts[1].length === 3 && parts[0].length >= 1 && !raw.includes('%')) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  } else if (commaCount > 1) {
    cleaned = cleaned.replace(/,/g, '');
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parsePercentage(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'string' && value.includes('%')) {
    return parseNumber(value);
  }
  const num = parseNumber(value);
  if (num > 0 && num <= 1.0001) {
    return Number((num * 100).toFixed(1));
  }
  return Number(num.toFixed(1));
}

function parseExcelDate(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && value > 20000 && value < 70000) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = cleanString(value);
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const m = dmy[2].padStart(2, '0');
    const y = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${y}-${m}-${d}`;
  }
  return str;
}

function parseFundingSource(value: unknown, goreAmount = 0, privAmount = 0): FundingSource {
  const norm = normalizeText(value);
  if (norm.includes('mixto') || (norm.includes('gore') && norm.includes('priv'))) {
    return 'Mixto';
  }
  if (
    norm.includes('priv') ||
    norm.includes('aporte') ||
    norm.includes('empresa') ||
    norm.includes('tercero') ||
    norm.includes('bloomberg') ||
    norm.includes('balloon') ||
    norm.includes('cultura') ||
    norm.includes('internacional')
  ) {
    return 'Privado';
  }
  if (norm.includes('gore') || norm.includes('fndr') || norm.includes('public') || norm.includes('regional')) {
    return 'GORE';
  }
  if (goreAmount > 0 && privAmount > 0) return 'Mixto';
  if (privAmount > 0 && goreAmount === 0) return 'Privado';
  return 'GORE';
}

function sheetToRows(sheet: XLSX.WorkSheet): RawRow[] {
  return XLSX.utils.sheet_to_json<RawRow>(sheet, {
    header: 1,
    defval: '',
    blankrows: true,
    raw: true,
  });
}

/**
 * Dynamically detects the real header row (typically around row 5, beneath titles & notes)
 * by scoring rows against priority domain keywords like 'Componente', 'Código servicio', 'Nivel', etc.
 */
export function detectHeaderRow(
  rows: RawRow[],
  startIndex = 0,
  endIndex = 20,
  customKeywords?: string[]
): number {
  const keywords = customKeywords && customKeywords.length > 0 ? customKeywords : HEADER_KEYWORDS;
  const maxRow = Math.min(rows.length - 1, endIndex);

  let bestRowIdx = -1;
  let bestScore = 0;

  for (let r = startIndex; r <= maxRow; r++) {
    const row = rows[r];
    if (!row || isRowEmpty(row)) continue;

    let score = 0;
    const normalizedCells = row.map((c) => normalizeText(c)).filter(Boolean);
    if (normalizedCells.length < 2) continue;

    for (const cell of normalizedCells) {
      if (
        cell === 'componente' ||
        cell.includes('codigo servicio') ||
        cell.includes('codigo de servicio') ||
        cell === 'nivel' ||
        cell === 'id registro'
      ) {
        score += 5;
        continue;
      }

      for (const kw of keywords) {
        if (cell === kw) {
          score += 3;
          break;
        } else if (cell.includes(kw)) {
          score += 2;
          break;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestRowIdx = r;
    }
  }

  return bestScore >= 2 ? bestRowIdx : -1;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h === candidate);
    if (idx !== -1) return idx;
  }
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h.includes(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

function detectWorkbookStructure(sheetNames: string[]): WorkbookStructureType {
  const normalizedNames = sheetNames.map((n) => normalizeText(n));
  const hasNumberedSheet = normalizedNames.some(
    (n) =>
      n.includes('2 control') ||
      n.includes('control servicios') ||
      n.includes('3 resumen') ||
      n.includes('10 avance') ||
      /^\d+\s+/.test(n)
  );
  return hasNumberedSheet ? 'numerada' : 'estandar';
}

function inferProjectName(fileName: string, workbook: XLSX.WorkBook): {
  name: string;
  shortName: string;
  codigoBip: string;
  periodo: string;
} {
  const cleanFileName = fileName
    .replace(/\.(xlsx|xls|csv)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let detectedTitle = '';
  let codigoBip = '';
  let periodo = '2026 - 2027';

  const candidateSheetName =
    workbook.SheetNames.find((s) => normalizeText(s).includes('resumen')) ||
    workbook.SheetNames[0];

  if (candidateSheetName) {
    const rows = sheetToRows(workbook.Sheets[candidateSheetName]);
    for (let r = 0; r < Math.min(4, rows.length); r++) {
      const row = rows[r] || [];
      for (let c = 0; c < Math.min(8, row.length); c++) {
        const text = cleanString(row[c]);
        if (!text) continue;
        const norm = normalizeText(text);
        if (!codigoBip && (norm.includes('bip') || /\d{8}-\d/.test(text))) {
          const bipMatch = text.match(/(\d{7,9}-\d)/);
          codigoBip = bipMatch ? `BIP ${bipMatch[1]}` : text.slice(0, 24);
        }
        if (norm.includes('periodo') || norm.includes('corte') || /202[4-9]/.test(text)) {
          const yearMatch = text.match(/202\d(\s*[-/]\s*202\d)?/);
          if (yearMatch) periodo = yearMatch[0];
        }
        if (
          !detectedTitle &&
          r <= 1 &&
          text.length >= 8 &&
          text.length <= 70 &&
          !norm.startsWith('nota') &&
          !norm.startsWith('fecha')
        ) {
          detectedTitle = text.replace(/^proyecto\s*:\s*/i, '').trim();
        }
      }
    }
  }

  const name = cleanFileName.length >= 4 ? cleanFileName : detectedTitle || 'Proyecto sin título';
  const shortName = name.length > 26 ? `${name.slice(0, 24).trim()}…` : name;

  return {
    name,
    shortName,
    codigoBip: codigoBip || `GORE-${Math.abs(hashString(name)).toString().slice(0, 5)}`,
    periodo,
  };
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

/**
 * Parses a month column header (e.g. "Mes 1", "Nov 2026", "Nov-26", "2026-11", or Excel date serial).
 */
function parseMonthHeaderToken(cell: unknown): { label: string; monthKey?: string } | null {
  if (cell === null || cell === undefined || cell === '') return null;

  // Excel serial date
  if (typeof cell === 'number' && cell > 40000 && cell < 65000) {
    const parsed = XLSX.SSF.parse_date_code(cell);
    if (parsed && parsed.y && parsed.m) {
      const mk = `${parsed.y}-${String(parsed.m).padStart(2, '0')}`;
      return { label: formatMonthLabel(mk), monthKey: mk };
    }
  }

  const str = cleanString(cell);
  const norm = normalizeText(str);
  if (!norm) return null;

  // "Mes 1", "Mes 12", "M1", "M18"
  const mesMatch = norm.match(/^(?:mes|m)\s*(\d{1,2})$/);
  if (mesMatch) {
    return { label: `Mes ${mesMatch[1]}` };
  }

  // "Nov 2026", "Nov-26", "Ene/27", "Dic 26"
  const mAbbrMatch = norm.match(/^([a-z]{3})[a-z]*[\s/-]+(\d{2,4})$/);
  if (mAbbrMatch && MONTH_ABBR_TO_NUM[mAbbrMatch[1]]) {
    const y = mAbbrMatch[2].length === 2 ? `20${mAbbrMatch[2]}` : mAbbrMatch[2];
    const mk = `${y}-${MONTH_ABBR_TO_NUM[mAbbrMatch[1]]}`;
    return { label: formatMonthLabel(mk), monthKey: mk };
  }

  // "2026-11" or "11/2026"
  const isoMatch = norm.match(/^(\d{4})[-/](\d{1,2})$/);
  if (isoMatch) {
    const mk = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}`;
    return { label: formatMonthLabel(mk), monthKey: mk };
  }
  const myMatch = norm.match(/^(\d{1,2})[-/](\d{4})$/);
  if (myMatch) {
    const mk = `${myMatch[2]}-${myMatch[1].padStart(2, '0')}`;
    return { label: formatMonthLabel(mk), monthKey: mk };
  }

  return null;
}

/**
 * Parses `1 Flujo aprobado` or `Flujo financiero` sheets.
 * Supports both horizontal layouts (Mes 1..18 or Nov 26..Jun 27 across columns)
 * and vertical layouts (months down rows with Planificado / Ejecutado columns).
 */
function parseCashflowSheet(
  sheet: XLSX.WorkSheet
): { points: MonthlyCashflowPoint[]; headerRow: number | null } {
  const rows = sheetToRows(sheet);

  // 1. Try Horizontal layout: find row with >= 3 month column tokens
  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const row = rows[r];
    if (!row || isRowEmpty(row)) continue;

    const monthCols: { colIdx: number; label: string; monthKey?: string }[] = [];
    for (let c = 0; c < row.length; c++) {
      const token = parseMonthHeaderToken(row[c]);
      if (token) {
        monthCols.push({ colIdx: c, ...token });
      }
    }

    if (monthCols.length >= 3) {
      // Look for an explicit Total/Flujo Planificado row AND/OR sum detail rows
      let totalPlannedRow: RawRow | null = null;
      let totalExecutedRow: RawRow | null = null;
      const detailSums = new Array<number>(monthCols.length).fill(0);
      let hasDetailData = false;

      for (let dr = r + 1; dr < rows.length; dr++) {
        const dRow = rows[dr];
        if (!dRow || isRowEmpty(dRow)) continue;
        const rowLabel = normalizeText(dRow.slice(0, 3).map(cleanString).join(' '));

        if (
          rowLabel.includes('ejecutado') ||
          rowLabel.includes('pagado') ||
          rowLabel.includes('gasto real')
        ) {
          totalExecutedRow = dRow;
          continue;
        }
        if (
          rowLabel.startsWith('total') ||
          rowLabel.includes('flujo mensual') ||
          rowLabel.includes('flujo aprobado') ||
          rowLabel.includes('planificado') ||
          rowLabel.includes('programado')
        ) {
          if (!rowLabel.includes('acumulad')) {
            totalPlannedRow = dRow;
          }
          continue;
        }

        // Accumulate non-summary rows
        let rowSum = 0;
        monthCols.forEach((mc, idx) => {
          const val = parseNumber(dRow[mc.colIdx]);
          if (val > 0) {
            detailSums[idx] += val;
            rowSum += val;
          }
        });
        if (rowSum > 0) hasDetailData = true;
      }

      if (totalPlannedRow || hasDetailData) {
        let planAcc = 0;
        let execAcc = 0;
        const points: MonthlyCashflowPoint[] = monthCols.map((mc, idx) => {
          const plan = totalPlannedRow
            ? Math.max(0, parseNumber(totalPlannedRow[mc.colIdx]))
            : Math.max(0, detailSums[idx]);
          const exec = totalExecutedRow
            ? Math.max(0, parseNumber(totalExecutedRow[mc.colIdx]))
            : 0;
          planAcc += plan;
          execAcc += exec;
          return {
            label: mc.label,
            monthKey: mc.monthKey,
            planificado: plan,
            planificadoAcumulado: planAcc,
            ejecutado: exec,
            ejecutadoAcumulado: execAcc,
          };
        });

        if (planAcc > 0 || execAcc > 0) {
          return { points, headerRow: r + 1 };
        }
      }
    }
  }

  // 2. Try Vertical layout: months in rows with Planificado / Ejecutado columns
  const headerIdx = detectHeaderRow(rows, 0, 15, [
    'mes',
    'periodo',
    'fecha',
    'planificado',
    'aprobado',
    'programado',
    'presupuesto',
    'ejecutado',
    'pagado',
    'flujo',
  ]);

  if (headerIdx !== -1) {
    const headers = (rows[headerIdx] || []).map((h) => normalizeText(h));
    const idxMes = findColumnIndex(headers, ['mes', 'periodo', 'fecha', 'etapa']);
    const idxPlan = findColumnIndex(headers, [
      'flujo aprobado',
      'planificado',
      'programado',
      'presupuesto',
      'aprobado',
      'flujo mensual',
      'monto',
    ]);
    const idxExec = findColumnIndex(headers, [
      'ejecutado',
      'pagado',
      'gasto real',
      'real',
      'desembolso',
    ]);

    if (idxMes !== -1 && idxPlan !== -1) {
      let planAcc = 0;
      let execAcc = 0;
      const points: MonthlyCashflowPoint[] = [];

      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        if (isRowEmpty(row) || isSummaryOrTotalRow(row)) continue;

        const rawLabel = row[idxMes];
        const token = parseMonthHeaderToken(rawLabel);
        const label = token?.label || cleanString(rawLabel);
        if (!label) continue;

        const plan = Math.max(0, parseNumber(row[idxPlan]));
        const exec = idxExec !== -1 ? Math.max(0, parseNumber(row[idxExec])) : 0;
        if (plan === 0 && exec === 0) continue;

        planAcc += plan;
        execAcc += exec;
        points.push({
          label,
          monthKey: token?.monthKey,
          planificado: plan,
          planificadoAcumulado: planAcc,
          ejecutado: exec,
          ejecutadoAcumulado: execAcc,
        });
      }

      if (points.length > 0) {
        return { points, headerRow: headerIdx + 1 };
      }
    }
  }

  return { points: [], headerRow: null };
}

/**
 * Merges real DAF Table 2 monthly payments into a parsed cashflow curve,
 * or synthesizes a realistic 12-month planned curve from the Approved Budget when no flow sheet exists.
 */
function buildCompleteCashflow(
  parsedPoints: MonthlyCashflowPoint[],
  presupuestoTotal: number,
  dafPayments: DafPaymentDocument[]
): MonthlyCashflowPoint[] {
  // Aggregate real DAF payments by monthKey
  const dafByMonth = new Map<string, number>();
  for (const p of dafPayments) {
    const mk = getMonthKey(p.fechaPago || p.fechaEmision);
    if (mk && p.monto > 0) {
      dafByMonth.set(mk, (dafByMonth.get(mk) || 0) + p.monto);
    }
  }

  if (parsedPoints.length > 0) {
    const hasExplicitExec = parsedPoints.some((pt) => pt.ejecutado > 0);
    if (hasExplicitExec || dafByMonth.size === 0) {
      return parsedPoints;
    }

    // Merge DAF payment amounts into matching monthKeys
    let execAcc = 0;
    return parsedPoints.map((pt) => {
      const exec = pt.monthKey ? dafByMonth.get(pt.monthKey) || 0 : pt.ejecutado;
      execAcc += exec;
      return {
        ...pt,
        ejecutado: exec,
        ejecutadoAcumulado: execAcc,
      };
    });
  }

  // Fallback: synthesize a planned S-curve distribution across 12 months (Nov 2026 .. Oct 2027)
  // or aligned with existing DAF payment months so projects with $0 paid NEVER show an empty chart!
  if (presupuestoTotal <= 0 && dafByMonth.size === 0) return [];

  const monthKeys: string[] = [];
  const existingKeys = Array.from(dafByMonth.keys()).sort();
  let startYear = 2026;
  let startMonth = 11; // Nov 2026 default per executive horizon

  if (existingKeys.length > 0) {
    const [y, m] = existingKeys[0].split('-').map(Number);
    if (y && m) {
      startYear = y;
      startMonth = m;
    }
  }

  for (let i = 0; i < 12; i++) {
    const totalM = startMonth - 1 + i;
    const y = startYear + Math.floor(totalM / 12);
    const m = (totalM % 12) + 1;
    monthKeys.push(`${y}-${String(m).padStart(2, '0')}`);
  }

  // Realistic bell-shaped project execution curve weights (sums to 1.0)
  const weights = [0.04, 0.06, 0.08, 0.1, 0.11, 0.12, 0.12, 0.11, 0.09, 0.07, 0.06, 0.04];
  let planAcc = 0;
  let execAcc = 0;

  return monthKeys.map((mk, idx) => {
    const plan =
      idx === monthKeys.length - 1
        ? Math.max(0, presupuestoTotal - planAcc)
        : Math.round(presupuestoTotal * weights[idx]);
    const exec = dafByMonth.get(mk) || 0;
    planAcc += plan;
    execAcc += exec;
    return {
      label: formatMonthLabel(mk),
      monthKey: mk,
      planificado: plan,
      planificadoAcumulado: planAcc,
      ejecutado: exec,
      ejecutadoAcumulado: execAcc,
    };
  });
}

/**
 * Parses budget/service control sheets:
 * - Standard structure: `PPTO ...`
 * - Numbered structure: `2 Control servicios`
 */
function parseBudgetSheet(
  sheet: XLSX.WorkSheet,
  projectId: string,
  projectName: string
): { lines: BudgetLine[]; headerRow: number | null } {
  const rows = sheetToRows(sheet);
  const headerIdx = detectHeaderRow(rows, 0, 15, [
    'codigo servicio',
    'componente',
    'nivel',
    'item',
    'partida',
    'presupuesto',
    'vigente',
    'comprometido',
    'ejecutado',
    'pagado',
    'saldo',
    'gore',
    'privado',
  ]);

  if (headerIdx === -1) {
    return { lines: [], headerRow: null };
  }

  const headers = (rows[headerIdx] || []).map((h) => normalizeText(h));

  const idxCodigo = findColumnIndex(headers, [
    'codigo servicio',
    'codigo de servicio',
    'cod. servicio',
    'cod servicio',
    'codigo',
    'id servicio',
    'item',
  ]);
  const idxComponente = findColumnIndex(headers, ['componente', 'eje', 'linea', 'area', 'categoria']);
  const idxNivel = findColumnIndex(headers, ['nivel', 'tipo', 'etapa', 'subcomponente']);
  const idxCargo = findColumnIndex(headers, [
    'item de cargo',
    'item cargo',
    'cargo',
    'rubro',
    'tipo de gasto',
    'cuenta',
    'clasificacion',
    'subtitulo',
  ]);
  const idxDesc = findColumnIndex(headers, [
    'descripcion',
    'nombre servicio',
    'servicio',
    'partida',
    'detalle',
    'actividad',
    'glosa',
    'nombre',
  ]);
  const idxFuenteRaw = findColumnIndex(headers, [
    'fuente de financiamiento',
    'fuente financiamiento',
    'fuente',
    'origen financiamiento',
    'financista',
  ]);
  const idxProveedor = findColumnIndex(headers, ['proveedor', 'ejecutor', 'consultora', 'contratista']);

  const idxGore = findColumnIndex(headers, [
    'presupuesto gore',
    'ppto gore',
    'aporte gore',
    'monto gore',
    'fndr',
    'gore',
  ]);
  const idxPrivado = findColumnIndex(headers, [
    'presupuesto privado',
    'ppto privado',
    'aporte privado',
    'aportes privados',
    'monto privado',
    'privado',
    'bloomberg',
    'balloon',
    'internacional',
  ]);
  const idxVigente = findColumnIndex(headers, [
    'presupuesto vigente',
    'ppto vigente',
    'presupuesto total',
    'monto vigente',
    'presupuesto aprobado',
    'presupuesto',
    'monto presupuestado',
    'total vigente',
    'monto total',
  ]);
  const idxComprometido = findColumnIndex(headers, [
    'comprometido',
    'monto comprometido',
    'adjudicado',
    'contratado',
    'compromiso',
  ]);
  const idxEjecutado = findColumnIndex(headers, [
    'ejecutado',
    'monto ejecutado',
    'pagado',
    'devengado',
    'monto pagado',
    'rendido',
    'gastado',
  ]);
  const idxSaldo = findColumnIndex(headers, ['saldo disponible', 'saldo por ejecutar', 'saldo', 'disponible']);
  const idxPct = findColumnIndex(headers, ['% ejecucion', 'ejecucion %', '% avance', 'avance financiero', '%']);
  const idxEstado = findColumnIndex(headers, ['estado', 'situacion', 'semaforo', 'estatus']);

  // Ensure idxFuente never points to a numeric amount column
  const amountColSet = new Set([idxGore, idxPrivado, idxVigente, idxComprometido, idxEjecutado, idxSaldo]);
  const idxFuente = idxFuenteRaw !== -1 && !amountColSet.has(idxFuenteRaw) ? idxFuenteRaw : -1;

  const lines: BudgetLine[] = [];

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (isRowEmpty(row) || isSummaryOrTotalRow(row)) continue;

    const componente = idxComponente !== -1 ? cleanString(row[idxComponente]) : '';
    const codigoServicio = idxCodigo !== -1 ? cleanString(row[idxCodigo]) : '';
    const descripcion = idxDesc !== -1 ? cleanString(row[idxDesc]) : '';
    const nivel = idxNivel !== -1 ? cleanString(row[idxNivel]) : '';
    const explicitCargo = idxCargo !== -1 ? cleanString(row[idxCargo]) : '';
    const fuenteCellRaw = idxFuente !== -1 ? row[idxFuente] : '';
    const fuenteRaw = isValidFunderName(fuenteCellRaw) ? cleanString(fuenteCellRaw) : '';

    if (!componente && !codigoServicio && !descripcion) continue;

    const rawGore = idxGore !== -1 ? parseNumber(row[idxGore]) : 0;
    const rawPrivado = idxPrivado !== -1 ? parseNumber(row[idxPrivado]) : 0;
    let presupuestoVigente = idxVigente !== -1 ? parseNumber(row[idxVigente]) : 0;

    if (presupuestoVigente === 0 && (rawGore > 0 || rawPrivado > 0)) {
      presupuestoVigente = rawGore + rawPrivado;
    }

    const comprometido = idxComprometido !== -1 ? parseNumber(row[idxComprometido]) : 0;
    const ejecutado = idxEjecutado !== -1 ? parseNumber(row[idxEjecutado]) : 0;

    if (presupuestoVigente === 0 && comprometido === 0 && ejecutado === 0) continue;

    const fuente = parseFundingSource(fuenteRaw, rawGore, rawPrivado);

    let presupuestoGore = rawGore;
    let presupuestoPrivado = rawPrivado;
    if (presupuestoGore === 0 && presupuestoPrivado === 0) {
      if (fuente === 'Privado') {
        presupuestoPrivado = presupuestoVigente;
      } else if (fuente === 'Mixto') {
        presupuestoGore = Math.round(presupuestoVigente * 0.75);
        presupuestoPrivado = presupuestoVigente - presupuestoGore;
      } else {
        presupuestoGore = presupuestoVigente;
      }
    }

    const detectedNamed = detectNamedPrivateFunder(`${fuenteRaw} ${descripcion} ${componente}`);
    const entidadFinanciera =
      detectedNamed ||
      (presupuestoPrivado > 0 &&
      isValidFunderName(fuenteRaw) &&
      !normalizeText(fuenteRaw).includes('gore') &&
      normalizeText(fuenteRaw) !== 'privado' &&
      normalizeText(fuenteRaw) !== 'mixto'
        ? fuenteRaw
        : undefined);

    const saldo =
      idxSaldo !== -1 && cleanString(row[idxSaldo]) !== ''
        ? parseNumber(row[idxSaldo])
        : Math.max(0, presupuestoVigente - ejecutado);

    const porcentajeEjecucion =
      idxPct !== -1 && cleanString(row[idxPct]) !== ''
        ? parsePercentage(row[idxPct])
        : presupuestoVigente > 0
          ? Number(((ejecutado / presupuestoVigente) * 100).toFixed(1))
          : 0;

    const estadoRaw = idxEstado !== -1 ? cleanString(row[idxEstado]) : '';
    const semaforo = normalizeTrafficLightFromText(estadoRaw, porcentajeEjecucion);
    const estado =
      estadoRaw ||
      (porcentajeEjecucion >= 95
        ? 'Ejecutado'
        : porcentajeEjecucion >= 50
          ? 'En ejecución'
          : comprometido > 0
            ? 'Comprometido'
            : 'Por licitar');

    const itemCargo = classifyCostItemCategory(explicitCargo, componente, nivel, descripcion);

    lines.push({
      id: `${projectId}-b-${r}`,
      projectId,
      projectName,
      codigoServicio: codigoServicio || `SRV-${String(lines.length + 1).padStart(3, '0')}`,
      componente: componente || 'Componente General',
      nivel: nivel || 'Operativo',
      itemCargo,
      descripcion: descripcion || componente || codigoServicio,
      fuente,
      entidadFinanciera,
      proveedor: idxProveedor !== -1 ? cleanString(row[idxProveedor]) : undefined,
      presupuestoVigente,
      presupuestoGore,
      presupuestoPrivado,
      comprometido: comprometido > 0 ? comprometido : ejecutado,
      ejecutado,
      saldo,
      porcentajeEjecucion,
      estado,
      semaforo,
    });
  }

  return { lines, headerRow: headerIdx + 1 };
}

/**
 * Parses `Seguimiento DAF` or `Documentos DAF` sheets:
 * - Table 1 (Compromisos): strictly up to Excel row 205 (index <= 204).
 * - Table 2 (Documentos y pagos): searches 'ID registro' around row 214.
 */
function parseDafSheet(
  sheet: XLSX.WorkSheet,
  projectId: string,
  projectName: string
): {
  commitments: DafCommitment[];
  payments: DafPaymentDocument[];
  table1HeaderRow: number | null;
  table2HeaderRow: number | null;
} {
  const rows = sheetToRows(sheet);
  const commitments: DafCommitment[] = [];
  const payments: DafPaymentDocument[] = [];

  const TABLE1_MAX_INDEX = Math.min(rows.length - 1, 204);
  const t1HeaderIdx = detectHeaderRow(rows, 0, Math.min(20, TABLE1_MAX_INDEX), [
    'codigo',
    'codigo servicio',
    'componente',
    'compromiso',
    'proveedor',
    'resolucion',
    'orden de compra',
    'monto comprometido',
    'pagado',
    'saldo',
    'estado',
  ]);

  if (t1HeaderIdx !== -1) {
    const headers = (rows[t1HeaderIdx] || []).map((h) => normalizeText(h));
    const idxCodigo = findColumnIndex(headers, [
      'codigo servicio',
      'codigo compromiso',
      'cod. compromiso',
      'id compromiso',
      'codigo',
      'n° compromiso',
      'numero',
    ]);
    const idxFecha = findColumnIndex(headers, ['fecha compromiso', 'fecha oc', 'fecha']);
    const idxComp = findColumnIndex(headers, ['componente', 'servicio', 'glosa', 'descripcion']);
    const idxProv = findColumnIndex(headers, ['proveedor', 'razon social', 'beneficiario', 'contratista']);
    const idxOc = findColumnIndex(headers, ['resolucion', 'oc', 'orden de compra', 'contrato', 'decreto']);
    const idxFuente = findColumnIndex(headers, ['fuente', 'financiamiento', 'origen']);
    const idxComprometido = findColumnIndex(headers, [
      'monto comprometido',
      'comprometido',
      'monto total',
      'valor compromiso',
      'monto',
    ]);
    const idxPagado = findColumnIndex(headers, ['monto pagado', 'pagado', 'devengado', 'ejecutado']);
    const idxSaldo = findColumnIndex(headers, ['saldo compromiso', 'saldo por pagar', 'saldo']);
    const idxEstado = findColumnIndex(headers, ['estado', 'situacion', 'semaforo']);

    for (let r = t1HeaderIdx + 1; r <= TABLE1_MAX_INDEX; r++) {
      const row = rows[r];
      if (isRowEmpty(row) || isSummaryOrTotalRow(row)) continue;

      const codigo = idxCodigo !== -1 ? cleanString(row[idxCodigo]) : '';
      const proveedor = idxProv !== -1 ? cleanString(row[idxProv]) : '';
      const componente = idxComp !== -1 ? cleanString(row[idxComp]) : '';
      const montoComprometido = idxComprometido !== -1 ? parseNumber(row[idxComprometido]) : 0;
      const montoPagado = idxPagado !== -1 ? parseNumber(row[idxPagado]) : 0;

      if (!codigo && !proveedor && montoComprometido === 0) continue;
      if (montoComprometido === 0 && montoPagado === 0) continue;

      const saldoCompromiso =
        idxSaldo !== -1 && cleanString(row[idxSaldo]) !== ''
          ? parseNumber(row[idxSaldo])
          : Math.max(0, montoComprometido - montoPagado);

      const estadoRaw = idxEstado !== -1 ? cleanString(row[idxEstado]) : '';
      const pctPagado = montoComprometido > 0 ? (montoPagado / montoComprometido) * 100 : 0;
      const semaforo = normalizeTrafficLightFromText(estadoRaw, pctPagado);

      commitments.push({
        id: `${projectId}-daf1-${r}`,
        projectId,
        projectName,
        codigo: codigo || `CMP-${String(commitments.length + 1).padStart(3, '0')}`,
        fecha: idxFecha !== -1 ? parseExcelDate(row[idxFecha]) : '',
        componente: componente || 'General',
        proveedor: proveedor || 'Proveedor por asignar',
        resolucionOc: idxOc !== -1 ? cleanString(row[idxOc]) || '—' : '—',
        fuente: parseFundingSource(idxFuente !== -1 ? row[idxFuente] : ''),
        montoComprometido,
        montoPagado,
        saldoCompromiso,
        estado: estadoRaw || (saldoCompromiso === 0 ? 'Pagado' : montoPagado > 0 ? 'Pago parcial' : 'Vigente'),
        semaforo,
        sourceRow: r + 1,
      });
    }
  }

  let t2HeaderIdx = -1;
  const searchEnd = Math.min(rows.length - 1, 240);
  for (let r = 205; r <= searchEnd; r++) {
    const row = rows[r];
    if (!row || isRowEmpty(row)) continue;
    const hasIdRegistro = row.some((cell) => {
      const n = normalizeText(cell);
      return n === 'id registro' || n.includes('id registro') || n === 'id_registro';
    });
    if (hasIdRegistro) {
      t2HeaderIdx = r;
      break;
    }
  }

  if (t2HeaderIdx === -1 && rows.length > 205) {
    for (let r = 205; r < rows.length; r++) {
      const row = rows[r];
      if (!row || isRowEmpty(row)) continue;
      const hasIdRegistro = row.some((cell) => {
        const n = normalizeText(cell);
        return n.includes('id registro') || n.includes('n° documento') || n.includes('numero documento');
      });
      if (hasIdRegistro) {
        t2HeaderIdx = r;
        break;
      }
    }
  }

  if (t2HeaderIdx !== -1) {
    const headers = (rows[t2HeaderIdx] || []).map((h) => normalizeText(h));
    const idxIdReg = findColumnIndex(headers, ['id registro', 'id_registro', 'id']);
    const idxTipoDoc = findColumnIndex(headers, ['tipo documento', 'tipo doc', 'documento', 'tipo']);
    const idxNumDoc = findColumnIndex(headers, [
      'n° documento',
      'numero documento',
      'folio',
      'factura',
      'n° factura',
      'numero',
    ]);
    const idxProv = findColumnIndex(headers, ['proveedor', 'razon social', 'emisor', 'beneficiario']);
    const idxComp = findColumnIndex(headers, ['componente', 'servicio', 'glosa', 'descripcion']);
    const idxCodCmp = findColumnIndex(headers, [
      'codigo compromiso',
      'codigo servicio',
      'compromiso',
      'oc',
      'referencia',
    ]);
    const idxFechaEmision = findColumnIndex(headers, ['fecha emision', 'fecha documento', 'emision']);
    const idxFechaPago = findColumnIndex(headers, ['fecha pago', 'fecha transferencia', 'fecha egreso', 'pago', 'fecha']);
    const idxFuente = findColumnIndex(headers, ['fuente', 'financiamiento', 'origen']);
    const idxMonto = findColumnIndex(headers, [
      'monto pagado',
      'monto bruto',
      'monto total',
      'monto documento',
      'monto',
      'valor',
    ]);
    const idxEstado = findColumnIndex(headers, ['estado pago', 'estado', 'situacion']);

    for (let r = t2HeaderIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (isRowEmpty(row) || isSummaryOrTotalRow(row)) continue;

      const idRegistro = idxIdReg !== -1 ? cleanString(row[idxIdReg]) : '';
      const numeroDocumento = idxNumDoc !== -1 ? cleanString(row[idxNumDoc]) : '';
      const monto = idxMonto !== -1 ? parseNumber(row[idxMonto]) : 0;

      if (!idRegistro && !numeroDocumento && monto === 0) continue;
      if (monto === 0 && !idRegistro) continue;

      const estadoRaw = idxEstado !== -1 ? cleanString(row[idxEstado]) : '';
      const semaforo = normalizeTrafficLightFromText(estadoRaw, monto > 0 ? 80 : 30);

      payments.push({
        id: `${projectId}-daf2-${r}`,
        projectId,
        projectName,
        idRegistro: idRegistro || `REG-${r + 1}`,
        tipoDocumento: idxTipoDoc !== -1 ? cleanString(row[idxTipoDoc]) || 'Factura Electrónica' : 'Factura Electrónica',
        numeroDocumento: numeroDocumento || '—',
        proveedor: idxProv !== -1 ? cleanString(row[idxProv]) || '—' : '—',
        componente: idxComp !== -1 ? cleanString(row[idxComp]) || 'General' : 'General',
        codigoCompromiso: idxCodCmp !== -1 ? cleanString(row[idxCodCmp]) || '—' : '—',
        fechaEmision: idxFechaEmision !== -1 ? parseExcelDate(row[idxFechaEmision]) : '',
        fechaPago: idxFechaPago !== -1 ? parseExcelDate(row[idxFechaPago]) : '',
        fuente: parseFundingSource(idxFuente !== -1 ? row[idxFuente] : ''),
        monto,
        estadoPago: estadoRaw || 'Pagado',
        semaforo,
        sourceRow: r + 1,
      });
    }
  }

  return {
    commitments,
    payments,
    table1HeaderRow: t1HeaderIdx !== -1 ? t1HeaderIdx + 1 : null,
    table2HeaderRow: t2HeaderIdx !== -1 ? t2HeaderIdx + 1 : null,
  };
}

function parseIndicatorsSheet(
  sheet: XLSX.WorkSheet,
  projectId: string,
  projectName: string
): { indicators: TechnicalIndicator[]; headerRow: number | null } {
  const rows = sheetToRows(sheet);
  const headerIdx = detectHeaderRow(rows, 0, 15, [
    'indicador',
    'componente',
    'actividad',
    'hito',
    'meta',
    'avance',
    'cumplimiento',
    'unidad',
    'nivel',
    'codigo',
  ]);

  if (headerIdx === -1) {
    return { indicators: [], headerRow: null };
  }

  const headers = (rows[headerIdx] || []).map((h) => normalizeText(h));
  const idxCodigo = findColumnIndex(headers, ['codigo', 'id', 'n°', 'cod']);
  const idxComp = findColumnIndex(headers, ['componente', 'eje', 'nivel', 'area']);
  const idxIndicador = findColumnIndex(headers, [
    'indicador',
    'nombre indicador',
    'actividad',
    'hito',
    'producto',
    'descripcion',
    'entregable',
  ]);
  const idxUnidad = findColumnIndex(headers, ['unidad', 'medida', 'u.m.']);
  const idxMeta = findColumnIndex(headers, ['meta', 'meta total', 'objetivo', 'comprometido', 'total']);
  const idxProg = findColumnIndex(headers, ['avance programado', 'programado', 'esperado', 'planificado']);
  const idxReal = findColumnIndex(headers, ['avance real', 'real', 'logrado', 'ejecutado', 'actual']);
  const idxPct = findColumnIndex(headers, ['% cumplimiento', 'cumplimiento', '% avance', 'avance %', 'porcentaje']);
  const idxResp = findColumnIndex(headers, ['responsable', 'unidad tecnica', 'area', 'encargado']);
  const idxEstado = findColumnIndex(headers, ['estado', 'semaforo', 'situacion']);

  const indicators: TechnicalIndicator[] = [];

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (isRowEmpty(row) || isSummaryOrTotalRow(row)) continue;

    const indicador = idxIndicador !== -1 ? cleanString(row[idxIndicador]) : '';
    const componente = idxComp !== -1 ? cleanString(row[idxComp]) : '';
    if (!indicador && !componente) continue;

    const unidad = idxUnidad !== -1 ? cleanString(row[idxUnidad]) || '%' : '%';
    const meta = idxMeta !== -1 ? parseNumber(row[idxMeta]) : 100;
    const isPercentUnit = unidad.includes('%') || meta === 100;

    const avanceRealRaw = idxReal !== -1 ? row[idxReal] : 0;
    const avanceReal = isPercentUnit ? parsePercentage(avanceRealRaw) : parseNumber(avanceRealRaw);

    const avanceProgRaw = idxProg !== -1 ? row[idxProg] : 0;
    const avanceProgramado =
      idxProg !== -1 && cleanString(avanceProgRaw) !== ''
        ? isPercentUnit
          ? parsePercentage(avanceProgRaw)
          : parseNumber(avanceProgRaw)
        : meta > 0
          ? Number((meta * 0.75).toFixed(1))
          : 75;

    let porcentajeCumplimiento = 0;
    if (idxPct !== -1 && cleanString(row[idxPct]) !== '') {
      porcentajeCumplimiento = parsePercentage(row[idxPct]);
    } else if (meta > 0) {
      porcentajeCumplimiento = Number(Math.min(100, (avanceReal / meta) * 100).toFixed(1));
    } else {
      porcentajeCumplimiento = avanceReal;
    }

    const expectedPct = meta > 0 ? (avanceProgramado / meta) * 100 : avanceProgramado;
    const brecha = Number((porcentajeCumplimiento - expectedPct).toFixed(1));

    const estadoRaw = idxEstado !== -1 ? cleanString(row[idxEstado]) : '';
    const semaforo = normalizeTrafficLightFromText(estadoRaw, porcentajeCumplimiento);

    indicators.push({
      id: `${projectId}-ind-${r}`,
      projectId,
      projectName,
      codigo: idxCodigo !== -1 ? cleanString(row[idxCodigo]) || `IND-${indicators.length + 1}` : `IND-${indicators.length + 1}`,
      componente: componente || 'Gestión Técnica',
      indicador: indicador || componente,
      unidad,
      meta: meta > 0 ? meta : 100,
      avanceProgramado,
      avanceReal,
      porcentajeCumplimiento,
      brecha,
      responsable: idxResp !== -1 ? cleanString(row[idxResp]) : undefined,
      estado: estadoRaw || (porcentajeCumplimiento >= 80 ? 'En meta' : porcentajeCumplimiento >= 50 ? 'Con brecha moderada' : 'Con atraso'),
      semaforo,
    });
  }

  return { indicators, headerRow: headerIdx + 1 };
}

function parseAlertsSheet(
  sheet: XLSX.WorkSheet,
  projectId: string,
  projectName: string
): { alerts: ProjectAlert[]; headerRow: number | null } {
  const rows = sheetToRows(sheet);
  const headerIdx = detectHeaderRow(rows, 0, 25, [
    'alerta',
    'severidad',
    'criticidad',
    'riesgo',
    'componente',
    'descripcion',
    'accion',
    'tipo',
  ]);

  if (headerIdx === -1) return { alerts: [], headerRow: null };

  const headers = (rows[headerIdx] || []).map((h) => normalizeText(h));
  const idxDesc = findColumnIndex(headers, ['descripcion', 'alerta', 'observacion', 'hallazgo', 'detalle']);
  if (idxDesc === -1) return { alerts: [], headerRow: null };

  const idxTipo = findColumnIndex(headers, ['tipo', 'categoria', 'ambito']);
  const idxSev = findColumnIndex(headers, ['severidad', 'nivel', 'criticidad', 'prioridad', 'semaforo', 'estado']);
  const idxComp = findColumnIndex(headers, ['componente', 'servicio', 'area']);
  const idxAccion = findColumnIndex(headers, ['accion', 'mitigacion', 'plan', 'gestion']);
  const idxFecha = findColumnIndex(headers, ['fecha', 'plazo', 'vencimiento']);

  const alerts: ProjectAlert[] = [];

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (isRowEmpty(row) || isSummaryOrTotalRow(row)) continue;

    const descripcion = cleanString(row[idxDesc]);
    if (!descripcion || descripcion.length < 4) continue;

    const tipoNorm = normalizeText(idxTipo !== -1 ? row[idxTipo] : '');
    let tipo: ProjectAlert['tipo'] = 'Financiera';
    if (tipoNorm.includes('tecnic') || tipoNorm.includes('obra') || tipoNorm.includes('avance')) {
      tipo = 'Técnica';
    } else if (tipoNorm.includes('daf') || tipoNorm.includes('pago') || tipoNorm.includes('factura')) {
      tipo = 'DAF';
    } else if (tipoNorm.includes('contrat') || tipoNorm.includes('licit')) {
      tipo = 'Contractual';
    }

    const severidad = normalizeTrafficLightFromText(
      idxSev !== -1 ? cleanString(row[idxSev]) : descripcion,
      40
    );

    alerts.push({
      id: `${projectId}-alert-${r}`,
      projectId,
      projectName,
      tipo,
      severidad,
      componente: idxComp !== -1 ? cleanString(row[idxComp]) || 'General' : 'General',
      descripcion,
      accionSugerida: idxAccion !== -1 ? cleanString(row[idxAccion]) : undefined,
      fechaLimite: idxFecha !== -1 ? parseExcelDate(row[idxFecha]) : undefined,
    });
  }

  return { alerts, headerRow: headerIdx + 1 };
}

/**
 * Parses `7 Aportes privados` sheet (Revitalización de Barrios):
 * Locates header row containing 'Institución' and groups each real institution
 * up to right before 'TOTAL APORTES', discarding any numeric or invalid labels.
 */
function parseAportesPrivadosSheet(sheet: XLSX.WorkSheet): {
  origins: FundingOriginEntry[];
  totalPrivado: number;
  headerRow: number | null;
} {
  const rows = sheetToRows(sheet);
  let headerIdx = -1;

  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const row = rows[r];
    if (!row || isRowEmpty(row)) continue;
    const hasInstitucion = row.some((cell) => {
      const n = normalizeText(cell);
      return n === 'institucion' || n.includes('institucion') || n === 'aportante';
    });
    if (hasInstitucion) {
      headerIdx = r;
      break;
    }
  }

  if (headerIdx === -1) {
    return { origins: [], totalPrivado: 0, headerRow: null };
  }

  const headers = (rows[headerIdx] || []).map((h) => normalizeText(h));
  const idxInst = findColumnIndex(headers, ['institucion', 'entidad', 'organizacion', 'aportante']);
  const idxMonto = findColumnIndex(headers, [
    'total aporte',
    'monto total',
    'aporte total',
    'total',
    'monto comprometido',
    'aporte comprometido',
    'aporte privado',
    'monto clp',
    'monto',
    'aporte',
    'valor',
  ]);

  if (idxInst === -1) {
    return { origins: [], totalPrivado: 0, headerRow: headerIdx + 1 };
  }

  const grouped = new Map<string, { label: string; amount: number }>();

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || isRowEmpty(row)) continue;

    // Stop immediately upon reaching TOTAL APORTES or any summary total row
    const hasTotalAportes = row.some((c) => {
      const n = normalizeText(c);
      return n.includes('total aportes') || n === 'total' || n === 'total general';
    });
    const rowPrefixText = row
      .slice(0, 6)
      .map((c) => normalizeText(c))
      .filter(Boolean)
      .join(' ');
    if (
      hasTotalAportes ||
      rowPrefixText.startsWith('total ') ||
      rowPrefixText === 'total' ||
      rowPrefixText.includes('total general')
    ) {
      break;
    }

    const rawInst = row[idxInst];
    if (!isValidFunderName(rawInst)) continue;

    const instLabel = cleanString(rawInst);
    let amount = idxMonto !== -1 ? parseNumber(row[idxMonto]) : 0;

    // If primary amount column is 0 or absent, scan numeric columns to the right of Institución
    if (amount <= 0) {
      for (let c = row.length - 1; c > idxInst; c--) {
        const val = parseNumber(row[c]);
        if (val > 1000) {
          amount = val;
          break;
        }
      }
    }

    if (amount <= 0) continue;

    const key = normalizeText(instLabel);
    const existing = grouped.get(key);
    if (existing) {
      existing.amount += amount;
    } else {
      grouped.set(key, { label: instLabel, amount });
    }
  }

  const origins: FundingOriginEntry[] = Array.from(grouped.values())
    .sort((a, b) => b.amount - a.amount)
    .map((entry) => ({
      name: entry.label,
      category: 'Privado',
      amount: entry.amount,
    }));

  const totalPrivado = origins.reduce((acc, o) => acc + o.amount, 0);

  return {
    origins,
    totalPrivado,
    headerRow: headerIdx + 1,
  };
}

interface ResumenFundingResult {
  presupuestoTotal: number;
  presupuestoGore: number;
  presupuestoPrivado: number;
  comprometido: number;
  ejecutadoPagado: number;
  avanceTecnico: number;
  authoritativeGore: number;
  authoritativePrivateOrigins: FundingOriginEntry[];
}

/**
 * Extracts clean authoritative totals from `Resumen` or `3 Resumen y alertas`:
 * - Aporte GORE: from 'Presupuesto total GORE' or 'Total' row of Resumen table.
 * - Red de Refugios Climáticos: 'Aporte Bloomberg' column from the 'Total' row of Resumen.
 * - ENVIS RM 2028: 'Aporte valorizado' column from the 'Total' row of Resumen -> 'Balloon Latam (Aporte Valorizado)'.
 */
function extractResumenFallback(sheet: XLSX.WorkSheet): ResumenFundingResult {
  const rows = sheetToRows(sheet);
  let presupuestoTotal = 0;
  let presupuestoGore = 0;
  let presupuestoPrivado = 0;
  let comprometido = 0;
  let ejecutadoPagado = 0;
  let avanceTecnico = 0;

  let authoritativeGore = 0;
  let bloombergTotal = 0;
  let valorizadoTotal = 0;

  // --- Pass 1: Table scan (Header with 'Aporte Bloomberg' / 'Aporte valorizado' / 'Aporte GORE' + 'Total' row) ---
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const row = rows[r];
    if (!row || isRowEmpty(row)) continue;
    const headers = row.map((c) => normalizeText(c));

    const colBloomberg = headers.findIndex(
      (h) => h.includes('aporte bloomberg') || h.includes('bloomberg')
    );
    const colValorizado = headers.findIndex(
      (h) => h.includes('aporte valorizado') || h.includes('valorizado')
    );
    const colGore = headers.findIndex(
      (h) =>
        h.includes('presupuesto total gore') ||
        h.includes('presupuesto gore') ||
        h.includes('aporte gore') ||
        h.includes('monto gore') ||
        h.includes('fndr') ||
        h === 'gore'
    );
    const colTotal = headers.findIndex(
      (h) => h === 'total' || h.includes('presupuesto total') || h.includes('monto total')
    );

    if (colBloomberg === -1 && colValorizado === -1 && colGore === -1) continue;

    // Look for the explicit 'Total' row below this header
    let foundTotalRow: RawRow | null = null;
    let sumGore = 0;
    let sumBloomberg = 0;
    let sumValorizado = 0;

    for (let dr = r + 1; dr < Math.min(rows.length, r + 60); dr++) {
      const dRow = rows[dr];
      if (!dRow || isRowEmpty(dRow)) continue;

      const rowHead = dRow
        .slice(0, 3)
        .map((c) => normalizeText(c))
        .filter(Boolean)
        .join(' ');

      if (
        rowHead === 'total' ||
        rowHead.startsWith('total ') ||
        rowHead.includes('total general') ||
        rowHead.includes('total proyecto')
      ) {
        foundTotalRow = dRow;
        break;
      }

      if (rowHead.startsWith('subtotal')) continue;

      if (colGore !== -1) sumGore += Math.max(0, parseNumber(dRow[colGore]));
      if (colBloomberg !== -1) sumBloomberg += Math.max(0, parseNumber(dRow[colBloomberg]));
      if (colValorizado !== -1) sumValorizado += Math.max(0, parseNumber(dRow[colValorizado]));
    }

    if (foundTotalRow) {
      if (colGore !== -1) {
        const v = parseNumber(foundTotalRow[colGore]);
        if (v > 0 && authoritativeGore === 0) authoritativeGore = v;
      }
      if (colBloomberg !== -1) {
        const v = parseNumber(foundTotalRow[colBloomberg]);
        if (v > 0 && bloombergTotal === 0) bloombergTotal = v;
      }
      if (colValorizado !== -1) {
        const v = parseNumber(foundTotalRow[colValorizado]);
        if (v > 0 && valorizadoTotal === 0) valorizadoTotal = v;
      }
      if (colTotal !== -1) {
        const v = parseNumber(foundTotalRow[colTotal]);
        if (v > 0 && presupuestoTotal === 0) presupuestoTotal = v;
      }
    } else {
      if (sumGore > 0 && authoritativeGore === 0) authoritativeGore = sumGore;
      if (sumBloomberg > 0 && bloombergTotal === 0) bloombergTotal = sumBloomberg;
      if (sumValorizado > 0 && valorizadoTotal === 0) valorizadoTotal = sumValorizado;
    }

    if (authoritativeGore > 0 || bloombergTotal > 0 || valorizadoTotal > 0) {
      break;
    }
  }

  // --- Pass 2: Key-value summary scan (e.g. '3 Resumen y alertas' -> 'Presupuesto total GORE') ---
  for (let r = 0; r < Math.min(rows.length, 65); r++) {
    const row = rows[r];
    if (!row || isRowEmpty(row)) continue;
    for (let c = 0; c < row.length - 1; c++) {
      const rawLabel = cleanString(row[c]);
      const label = normalizeText(rawLabel);
      if (!label) continue;

      let val = 0;
      for (let k = c + 1; k < Math.min(row.length, c + 4); k++) {
        const parsed = parseNumber(row[k]);
        if (parsed > 0) {
          val = parsed;
          break;
        }
      }
      if (val === 0) continue;

      if (
        label.includes('presupuesto total gore') ||
        label.includes('total presupuesto gore') ||
        label.includes('monto total gore') ||
        label.includes('aporte total gore')
      ) {
        authoritativeGore = val;
        presupuestoGore = val;
      } else if (
        !presupuestoGore &&
        (label.includes('aporte gore') || label.includes('presupuesto gore') || label.includes('fndr'))
      ) {
        presupuestoGore = val;
        if (authoritativeGore === 0) authoritativeGore = val;
      } else if (label.includes('aporte bloomberg') || label === 'bloomberg') {
        if (bloombergTotal === 0) bloombergTotal = val;
      } else if (label.includes('aporte valorizado')) {
        if (valorizadoTotal === 0) valorizadoTotal = val;
      } else if (
        !presupuestoPrivado &&
        (label.includes('aporte privado') ||
          label.includes('aportes privados') ||
          label.includes('presupuesto privado') ||
          label.includes('aporte internacional'))
      ) {
        presupuestoPrivado = val;
      } else if (
        !presupuestoTotal &&
        (label.includes('presupuesto total') ||
          label.includes('presupuesto vigente') ||
          label.includes('presupuesto aprobado'))
      ) {
        presupuestoTotal = val;
      } else if (!comprometido && label.includes('comprometido')) {
        comprometido = val;
      } else if (
        !ejecutadoPagado &&
        (label.includes('ejecutado') || label.includes('pagado') || label.includes('devengado'))
      ) {
        ejecutadoPagado = val;
      } else if (
        !avanceTecnico &&
        (label.includes('avance tecnico') || label.includes('avance fisico'))
      ) {
        avanceTecnico = val <= 1 ? Number((val * 100).toFixed(1)) : val;
      }
    }
  }

  const authoritativePrivateOrigins: FundingOriginEntry[] = [];
  if (bloombergTotal > 0) {
    authoritativePrivateOrigins.push({
      name: 'Aporte Bloomberg',
      category: 'Privado',
      amount: bloombergTotal,
    });
  }
  if (valorizadoTotal > 0) {
    authoritativePrivateOrigins.push({
      name: 'Balloon Latam (Aporte Valorizado)',
      category: 'Privado',
      amount: valorizadoTotal,
    });
  }

  if (presupuestoGore === 0 && authoritativeGore > 0) {
    presupuestoGore = authoritativeGore;
  }

  return {
    presupuestoTotal,
    presupuestoGore,
    presupuestoPrivado,
    comprometido,
    ejecutadoPagado,
    avanceTecnico,
    authoritativeGore,
    authoritativePrivateOrigins,
  };
}

/**
 * Builds clean, non-duplicated funding origin categories:
 * 1. Aporte GORE from authoritative Resumen / 3 Resumen y alertas (or budget lines fallback).
 * 2. Private / International origins strictly from ONE authoritative source:
 *    - `7 Aportes privados` sheet (Revitalización de Barrios)
 *    - `Aporte Bloomberg` / `Balloon Latam (Aporte Valorizado)` from `Resumen` Total row
 *    - Valid non-numeric fallback from budget lines if neither exists.
 */
function buildFundingOrigins(
  authoritativeGore: number,
  authoritativePrivadoFromAportesSheet: FundingOriginEntry[],
  authoritativePrivadoFromResumen: FundingOriginEntry[],
  budgetLines: BudgetLine[],
  fallbackPrivadoTotal: number
): FundingOriginEntry[] {
  const origins: FundingOriginEntry[] = [];

  if (authoritativeGore > 0) {
    origins.push({ name: 'Aporte GORE', category: 'GORE', amount: authoritativeGore });
  }

  // Priority 1: `7 Aportes privados` sheet institutions
  if (authoritativePrivadoFromAportesSheet.length > 0) {
    for (const entry of authoritativePrivadoFromAportesSheet) {
      if (isValidFunderName(entry.name) && entry.amount > 0) {
        origins.push(entry);
      }
    }
    return origins;
  }

  // Priority 2: Authoritative Resumen columns ('Aporte Bloomberg', 'Balloon Latam (Aporte Valorizado)')
  if (authoritativePrivadoFromResumen.length > 0) {
    for (const entry of authoritativePrivadoFromResumen) {
      if (isValidFunderName(entry.name) && entry.amount > 0) {
        origins.push(entry);
      }
    }
    return origins;
  }

  // Priority 3: Clean non-numeric private funders from budget lines
  const privateMap = new Map<string, number>();
  for (const line of budgetLines) {
    if (line.presupuestoPrivado > 0) {
      const candidate = line.entidadFinanciera;
      const label =
        candidate && isValidFunderName(candidate) ? candidate : 'Otros Aportes Privados';
      privateMap.set(label, (privateMap.get(label) || 0) + line.presupuestoPrivado);
    }
  }

  if (privateMap.size > 0) {
    for (const [name, amount] of privateMap.entries()) {
      if (isValidFunderName(name) && amount > 0) {
        origins.push({ name, category: 'Privado', amount });
      }
    }
  } else if (fallbackPrivadoTotal > 0) {
    origins.push({
      name: 'Otros Aportes Privados',
      category: 'Privado',
      amount: fallbackPrivadoTotal,
    });
  }

  return origins;
}

/**
 * Main entry point: reads a browser `File` (.xlsx / .xls) using SheetJS and builds a complete `ProjectData` model.
 */
export async function parseExcelFile(file: File): Promise<ProjectData> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: false });

  const sheetNames = workbook.SheetNames;
  const estructura = detectWorkbookStructure(sheetNames);
  const meta = inferProjectName(file.name, workbook);
  const projectId = `proj-${Math.abs(hashString(`${file.name}-${Date.now()}`)).toString(36)}`;

  let budgetLines: BudgetLine[] = [];
  let dafCommitments: DafCommitment[] = [];
  let dafPayments: DafPaymentDocument[] = [];
  let technicalIndicators: TechnicalIndicator[] = [];
  let alerts: ProjectAlert[] = [];
  let parsedCashflow: MonthlyCashflowPoint[] = [];
  let aportesPrivadosOrigins: FundingOriginEntry[] = [];
  const parsedSheets: ParsedSheetSummary[] = [];

  let resumenFallback: ResumenFundingResult | null = null;

  for (const sheetName of sheetNames) {
    const norm = normalizeText(sheetName);
    const sheet = workbook.Sheets[sheetName];

    // 0. Private contributions sheet: `7 Aportes privados`
    if (norm.includes('aportes privados') || norm.includes('7 aportes')) {
      const aportesResult = parseAportesPrivadosSheet(sheet);
      if (aportesResult.origins.length > 0) {
        aportesPrivadosOrigins = aportesPrivadosOrigins.concat(aportesResult.origins);
      }
      parsedSheets.push({
        sheetName,
        role: 'aportes',
        headerRowDetected: aportesResult.headerRow,
        recordsExtracted: aportesResult.origins.length,
      });
      continue;
    }

    // 1. Flow sheets: `1 Flujo aprobado` or `Flujo financiero`
    if (norm.includes('flujo') || norm.includes('cronograma financiero')) {
      const flowResult = parseCashflowSheet(sheet);
      if (flowResult.points.length > parsedCashflow.length) {
        parsedCashflow = flowResult.points;
      }
      parsedSheets.push({
        sheetName,
        role: 'flujo',
        headerRowDetected: flowResult.headerRow,
        recordsExtracted: flowResult.points.length,
      });
      continue;
    }

    // 2. DAF Sheets: `Seguimiento DAF` or `Documentos DAF`
    if (norm.includes('daf') || norm.includes('seguimiento daf') || norm.includes('documentos daf')) {
      const dafResult = parseDafSheet(sheet, projectId, meta.name);
      dafCommitments = dafCommitments.concat(dafResult.commitments);
      dafPayments = dafPayments.concat(dafResult.payments);
      parsedSheets.push({
        sheetName,
        role: 'daf',
        headerRowDetected: dafResult.table1HeaderRow,
        recordsExtracted: dafResult.commitments.length + dafResult.payments.length,
        notes: `Tabla 1 (≤ fila 205): ${dafResult.commitments.length} compromisos · Tabla 2 (ID registro fila ${dafResult.table2HeaderRow ?? 'N/D'}): ${dafResult.payments.length} pagos`,
      });
      continue;
    }

    // 3. Budget / Control Servicios sheets
    if (
      norm.includes('ppto') ||
      norm.includes('presupuesto') ||
      norm.includes('control servicios') ||
      norm.includes('2 control')
    ) {
      const budgetResult = parseBudgetSheet(sheet, projectId, meta.name);
      budgetLines = budgetLines.concat(budgetResult.lines);
      parsedSheets.push({
        sheetName,
        role: 'presupuesto',
        headerRowDetected: budgetResult.headerRow,
        recordsExtracted: budgetResult.lines.length,
      });
      continue;
    }

    // 4. Technical indicators / Avance sheets
    if (
      norm.includes('indicadores') ||
      norm.includes('ficha') ||
      norm.includes('10 avance') ||
      norm === 'avance' ||
      norm.includes('avance tecnico')
    ) {
      const indResult = parseIndicatorsSheet(sheet, projectId, meta.name);
      technicalIndicators = technicalIndicators.concat(indResult.indicators);
      parsedSheets.push({
        sheetName,
        role: 'indicadores',
        headerRowDetected: indResult.headerRow,
        recordsExtracted: indResult.indicators.length,
      });
      continue;
    }

    // 5. Alerts / Resumen y alertas sheets
    if (norm.includes('alerta') || norm.includes('3 resumen')) {
      const alertResult = parseAlertsSheet(sheet, projectId, meta.name);
      alerts = alerts.concat(alertResult.alerts);
      const fallback = extractResumenFallback(sheet);
      if (
        !resumenFallback ||
        fallback.authoritativeGore > resumenFallback.authoritativeGore ||
        fallback.presupuestoTotal > resumenFallback.presupuestoTotal
      ) {
        resumenFallback = fallback;
      }
      parsedSheets.push({
        sheetName,
        role: 'alertas',
        headerRowDetected: alertResult.headerRow,
        recordsExtracted: alertResult.alerts.length,
      });
      continue;
    }

    // 6. General Resumen sheet
    if (norm.includes('resumen')) {
      const fallback = extractResumenFallback(sheet);
      if (
        !resumenFallback ||
        fallback.authoritativePrivateOrigins.length >
          resumenFallback.authoritativePrivateOrigins.length ||
        fallback.authoritativeGore > resumenFallback.authoritativeGore
      ) {
        resumenFallback = fallback;
      }
      const possibleBudget = parseBudgetSheet(sheet, projectId, meta.name);
      if (budgetLines.length === 0 && possibleBudget.lines.length > 0) {
        budgetLines = possibleBudget.lines;
      }
      parsedSheets.push({
        sheetName,
        role: 'resumen',
        headerRowDetected: possibleBudget.headerRow,
        recordsExtracted: possibleBudget.lines.length,
      });
      continue;
    }

    parsedSheets.push({
      sheetName,
      role: 'otra',
      headerRowDetected: null,
      recordsExtracted: 0,
    });
  }

  if (budgetLines.length === 0 && sheetNames.length > 0) {
    const firstTry = parseBudgetSheet(workbook.Sheets[sheetNames[0]], projectId, meta.name);
    if (firstTry.lines.length > 0) {
      budgetLines = firstTry.lines;
    }
  }

  // Reconcile financial totals cleanly without duplicating subtotals + line items
  let presupuestoGore =
    resumenFallback && resumenFallback.authoritativeGore > 0
      ? resumenFallback.authoritativeGore
      : budgetLines.reduce((acc, l) => acc + l.presupuestoGore, 0);

  const authoritativePrivadoFromResumen = resumenFallback?.authoritativePrivateOrigins || [];
  const fundingOrigins = buildFundingOrigins(
    presupuestoGore,
    aportesPrivadosOrigins,
    authoritativePrivadoFromResumen,
    budgetLines,
    resumenFallback?.presupuestoPrivado || 0
  );

  let presupuestoPrivado = fundingOrigins
    .filter((o) => o.category === 'Privado')
    .reduce((acc, o) => acc + o.amount, 0);

  let presupuestoTotal =
    presupuestoGore + presupuestoPrivado > 0
      ? presupuestoGore + presupuestoPrivado
      : budgetLines.reduce((acc, l) => acc + l.presupuestoVigente, 0);

  let comprometido = budgetLines.reduce((acc, l) => acc + l.comprometido, 0);
  let ejecutadoPagado = budgetLines.reduce((acc, l) => acc + l.ejecutado, 0);

  if (presupuestoTotal === 0 && resumenFallback) {
    presupuestoGore = resumenFallback.presupuestoGore;
    presupuestoPrivado = resumenFallback.presupuestoPrivado;
    presupuestoTotal =
      resumenFallback.presupuestoTotal || presupuestoGore + presupuestoPrivado;
    comprometido = resumenFallback.comprometido;
    ejecutadoPagado = resumenFallback.ejecutadoPagado;
  }

  if (comprometido === 0 && dafCommitments.length > 0) {
    comprometido = dafCommitments.reduce((acc, c) => acc + c.montoComprometido, 0);
  }
  if (ejecutadoPagado === 0 && dafPayments.length > 0) {
    ejecutadoPagado = dafPayments.reduce((acc, p) => acc + p.monto, 0);
  }
  if (presupuestoTotal === 0 && comprometido > 0) {
    presupuestoTotal = comprometido;
    presupuestoGore = comprometido;
  }

  const saldoDisponible = Math.max(0, presupuestoTotal - ejecutadoPagado);
  const porcentajeComprometido =
    presupuestoTotal > 0 ? Number(((comprometido / presupuestoTotal) * 100).toFixed(1)) : 0;
  const porcentajeEjecucion =
    presupuestoTotal > 0 ? Number(((ejecutadoPagado / presupuestoTotal) * 100).toFixed(1)) : 0;

  const avanceTecnicoPromedio =
    technicalIndicators.length > 0
      ? Number(
          (
            technicalIndicators.reduce((acc, ind) => acc + ind.porcentajeCumplimiento, 0) /
            technicalIndicators.length
          ).toFixed(1)
        )
      : resumenFallback?.avanceTecnico || porcentajeEjecucion;

  const monthlyCashflow = buildCompleteCashflow(
    parsedCashflow,
    presupuestoTotal,
    dafPayments
  );

  if (alerts.length === 0) {
    for (const line of budgetLines) {
      if (line.semaforo === 'rojo' && line.presupuestoVigente > 0) {
        alerts.push({
          id: `${projectId}-auto-b-${line.id}`,
          projectId,
          projectName: meta.name,
          tipo: 'Financiera',
          severidad: 'rojo',
          componente: line.componente,
          descripcion: `Baja ejecución financiera (${line.porcentajeEjecucion}%) en ${line.codigoServicio} — ${line.descripcion}.`,
          accionSugerida: 'Revisar calendario de licitación y devengo con unidad técnica.',
        });
      }
    }
    for (const ind of technicalIndicators) {
      if (ind.semaforo === 'rojo') {
        alerts.push({
          id: `${projectId}-auto-t-${ind.id}`,
          projectId,
          projectName: meta.name,
          tipo: 'Técnica',
          severidad: 'rojo',
          componente: ind.componente,
          descripcion: `Brecha técnica crítica (${ind.porcentajeCumplimiento}% cumplimiento) en indicador "${ind.indicador}".`,
          accionSugerida: 'Levantar plan de recuperación con contraparte técnica.',
        });
      }
    }
  }

  const today = new Date();
  const fechaCorte = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;

  return {
    id: projectId,
    name: meta.name,
    shortName: meta.shortName,
    fileName: file.name,
    codigoBip: meta.codigoBip,
    periodo: meta.periodo,
    fechaCorte,
    estructura,
    resumenFinanciero: {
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
    },
    fundingOrigins,
    monthlyCashflow,
    budgetLines,
    dafCommitments,
    dafPayments,
    technicalIndicators,
    alerts,
    parsedSheets,
    isSample: false,
  };
}

/**
 * Generates and downloads a real multi-sheet `.xlsx` template workbook demonstrating
 * Row-5 headers, `1 Flujo aprobado` monthly sheet, and split DAF sheet layout.
 */
export function downloadSampleExcelTemplate(project: ProjectData): void {
  const wb = XLSX.utils.book_new();

  // Sheet 0: Flujo aprobado (horizontal layout)
  const flowSheetName = project.estructura === 'numerada' ? '1 Flujo aprobado' : 'Flujo financiero';
  const flowRows: unknown[][] = [
    [`FLUJO FINANCIERO APROBADO — ${project.name}`],
    [`Código: ${project.codigoBip}`, `Período: ${project.periodo}`],
    ['Nota: Flujo mensual planificado vs ejecutado en pesos chilenos (CLP).'],
    [],
    ['Concepto', ...project.monthlyCashflow.map((m) => m.label)],
    ['Flujo Planificado Mensual', ...project.monthlyCashflow.map((m) => m.planificado)],
    ['Gasto Real Pagado', ...project.monthlyCashflow.map((m) => m.ejecutado)],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(flowRows), flowSheetName);

  // Sheet 1: Budget / Control servicios (headers on Row 5)
  const budgetSheetName =
    project.estructura === 'numerada' ? '2 Control servicios' : `PPTO ${project.shortName.slice(0, 18)}`;

  const budgetRows: unknown[][] = [
    [`CONTROL FINANCIERO Y PRESUPUESTARIO — ${project.name}`],
    [`Código: ${project.codigoBip}`, `Período: ${project.periodo}`, `Corte: ${project.fechaCorte}`],
    ['Nota: Montos expresados en pesos chilenos (CLP). Encabezados en fila 5.'],
    [],
    [
      'Código servicio',
      'Componente',
      'Nivel',
      'Ítem de cargo',
      'Descripción',
      'Fuente',
      'Proveedor',
      'Presupuesto GORE',
      'Aporte Privado',
      'Presupuesto Vigente',
      'Comprometido',
      'Ejecutado',
      'Saldo',
      '% Ejecución',
      'Estado',
    ],
    ...project.budgetLines.map((b) => [
      b.codigoServicio,
      b.componente,
      b.nivel,
      b.itemCargo,
      b.descripcion,
      b.entidadFinanciera || b.fuente,
      b.proveedor || '',
      b.presupuestoGore,
      b.presupuestoPrivado,
      b.presupuestoVigente,
      b.comprometido,
      b.ejecutado,
      b.saldo,
      b.porcentajeEjecucion / 100,
      b.estado,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(budgetRows), budgetSheetName);

  // Sheet 2: Technical Indicators (headers on Row 5)
  const indSheetName = project.estructura === 'numerada' ? '10 Avance' : 'Indicadores ficha';
  const indRows: unknown[][] = [
    [`SEGUIMIENTO TÉCNICO E INDICADORES — ${project.name}`],
    [`Código: ${project.codigoBip}`],
    ['Nota: Avance acumulado respecto a meta comprometida.'],
    [],
    [
      'Código',
      'Componente',
      'Indicador',
      'Unidad',
      'Meta',
      'Avance Programado',
      'Avance Real',
      '% Cumplimiento',
      'Responsable',
      'Estado',
    ],
    ...project.technicalIndicators.map((ind) => [
      ind.codigo,
      ind.componente,
      ind.indicador,
      ind.unidad,
      ind.meta,
      ind.avanceProgramado,
      ind.avanceReal,
      ind.porcentajeCumplimiento / 100,
      ind.responsable || '',
      ind.estado,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(indRows), indSheetName);

  // Sheet 3: Resumen y alertas (headers on Row 5)
  const alertSheetName = project.estructura === 'numerada' ? '3 Resumen y alertas' : 'Resumen';
  const alertRows: unknown[][] = [
    [`RESUMEN Y ALERTAS — ${project.name}`],
    ['Presupuesto Total', project.resumenFinanciero.presupuestoTotal],
    ['Aporte GORE', project.resumenFinanciero.presupuestoGore, 'Aporte Privado', project.resumenFinanciero.presupuestoPrivado],
    [],
    ['Tipo', 'Severidad', 'Componente', 'Descripción', 'Acción', 'Fecha'],
    ...project.alerts.map((a) => [
      a.tipo,
      a.severidad === 'rojo' ? 'Crítico' : a.severidad === 'ambar' ? 'Alerta' : 'Normal',
      a.componente,
      a.descripcion,
      a.accionSugerida || '',
      a.fechaLimite || '',
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(alertRows), alertSheetName);

  // Sheet 4: Seguimiento DAF (Table 1 rows 5..205, Table 2 starting at row 214 with 'ID registro')
  const dafRows: unknown[][] = [];
  dafRows.push([`SEGUIMIENTO DAF — ${project.name}`]);
  dafRows.push(['Tabla 1: Compromisos presupuestarios (hasta fila 205)']);
  dafRows.push(['Tabla 2: Documentos y pagos DAF (encabezado ID registro en fila 214)']);
  dafRows.push([]);
  dafRows.push([
    'Código servicio',
    'Fecha',
    'Componente',
    'Proveedor',
    'Resolución / OC',
    'Fuente',
    'Monto Comprometido',
    'Monto Pagado',
    'Saldo Compromiso',
    'Estado',
  ]);
  for (const c of project.dafCommitments) {
    dafRows.push([
      c.codigo,
      c.fecha,
      c.componente,
      c.proveedor,
      c.resolucionOc,
      c.fuente,
      c.montoComprometido,
      c.montoPagado,
      c.saldoCompromiso,
      c.estado,
    ]);
  }
  while (dafRows.length < 213) {
    dafRows.push([]);
  }
  dafRows.push([
    'ID registro',
    'Tipo documento',
    'N° documento',
    'Proveedor',
    'Componente',
    'Código compromiso',
    'Fecha emisión',
    'Fecha pago',
    'Fuente',
    'Monto pagado',
    'Estado pago',
  ]);
  for (const p of project.dafPayments) {
    dafRows.push([
      p.idRegistro,
      p.tipoDocumento,
      p.numeroDocumento,
      p.proveedor,
      p.componente,
      p.codigoCompromiso,
      p.fechaEmision,
      p.fechaPago,
      p.fuente,
      p.monto,
      p.estadoPago,
    ]);
  }

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dafRows), 'Seguimiento DAF');

  const safeFileName = `${project.name.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ\s-]/g, '').trim()}.xlsx`;
  XLSX.writeFile(wb, safeFileName);
}
