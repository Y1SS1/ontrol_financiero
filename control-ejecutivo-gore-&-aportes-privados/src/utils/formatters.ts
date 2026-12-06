import type { TrafficLightStatus } from '../types/project';

/**
 * Formats a number in Chilean Pesos with space after `$` and dot thousand separators.
 * Example: 499976540 -> "$ 499.976.540"
 */
export function formatCLP(value: number | null | undefined): string {
  const num = Number.isFinite(value) ? Math.round(value as number) : 0;
  const isNegative = num < 0;
  const absFormatted = Math.abs(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNegative ? `-$ ${absFormatted}` : `$ ${absFormatted}`;
}

/**
 * Compact CLP representation for chart axis labels (e.g. "$ 450M", "$ 1,8MM").
 */
export function formatCLPCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    const billions = (abs / 1_000_000_000).toFixed(1).replace('.', ',');
    return `${sign}$ ${billions}MM`;
  }
  if (abs >= 1_000_000) {
    const millions = Math.round(abs / 1_000_000);
    return `${sign}$ ${millions}M`;
  }
  if (abs >= 1_000) {
    const thousands = Math.round(abs / 1_000);
    return `${sign}$ ${thousands}K`;
  }
  return `${sign}$ ${Math.round(abs)}`;
}

/**
 * Formats a percentage using Chilean decimal comma (e.g. 74.5 -> "74,5%").
 */
export function formatPercent(value: number | null | undefined, decimals = 1): string {
  const num = Number.isFinite(value) ? (value as number) : 0;
  return `${num.toFixed(decimals).replace('.', ',')}%`;
}

/**
 * Computes financial/technical traffic light status based on execution percentage.
 */
export function computeTrafficLight(percentage: number): TrafficLightStatus {
  if (percentage >= 70) return 'verde';
  if (percentage >= 45) return 'ambar';
  return 'rojo';
}

export function normalizeTrafficLightFromText(
  text: string | undefined,
  fallbackPct?: number
): TrafficLightStatus {
  const clean = (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (
    clean.includes('rojo') ||
    clean.includes('critico') ||
    clean.includes('atras') ||
    clean.includes('riesgo alto') ||
    clean.includes('rechaz') ||
    clean.includes('vencid') ||
    clean.includes('observad') ||
    clean.includes('bloque')
  ) {
    return 'rojo';
  }
  if (
    clean.includes('ambar') ||
    clean.includes('amarill') ||
    clean.includes('alerta') ||
    clean.includes('en proceso') ||
    clean.includes('pendiente') ||
    clean.includes('parcial') ||
    clean.includes('tramite') ||
    clean.includes('revision') ||
    clean.includes('riesgo medio')
  ) {
    return 'ambar';
  }
  if (
    clean.includes('verde') ||
    clean.includes('pagad') ||
    clean.includes('cumplid') ||
    clean.includes('aprob') ||
    clean.includes('al dia') ||
    clean.includes('normal') ||
    clean.includes('complet') ||
    clean.includes('vigente') ||
    clean.includes('adjudic')
  ) {
    return 'verde';
  }

  if (typeof fallbackPct === 'number') {
    return computeTrafficLight(fallbackPct);
  }
  return 'ambar';
}

export function getTrafficLightConfig(status: TrafficLightStatus): {
  label: string;
  hex: string;
  textClass: string;
  dotClass: string;
  barClass: string;
  softBgClass: string;
} {
  switch (status) {
    case 'verde':
      return {
        label: 'En curso / Normal',
        hex: '#10B981',
        textClass: 'text-[#047857]',
        dotClass: 'bg-[#10B981]',
        barClass: 'bg-[#10B981]',
        softBgClass: 'bg-[#ECFDF5]',
      };
    case 'ambar':
      return {
        label: 'En observación',
        hex: '#F59E0B',
        textClass: 'text-[#B45309]',
        dotClass: 'bg-[#F59E0B]',
        barClass: 'bg-[#F59E0B]',
        softBgClass: 'bg-[#FFFBEB]',
      };
    case 'rojo':
      return {
        label: 'Alerta crítica',
        hex: '#EF4444',
        textClass: 'text-[#B91C1C]',
        dotClass: 'bg-[#EF4444]',
        barClass: 'bg-[#EF4444]',
        softBgClass: 'bg-[#FEF2F2]',
      };
  }
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${d}/${m}/${y}`;
  }
  return trimmed;
}

export function getMonthKey(dateStr: string): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  // ISO YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmyMatch) {
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${year}-${month}`;
  }
  return null;
}

const MONTH_NAMES_ES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

export function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  const mIdx = Number(month) - 1;
  if (mIdx >= 0 && mIdx < 12) {
    return `${MONTH_NAMES_ES[mIdx]} ${year.slice(2)}`;
  }
  return monthKey;
}
