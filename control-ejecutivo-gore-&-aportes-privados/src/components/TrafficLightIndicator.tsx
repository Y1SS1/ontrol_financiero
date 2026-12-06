import type { TrafficLightStatus } from '../types/project';
import { getTrafficLightConfig } from '../utils/formatters';

interface TrafficLightIndicatorProps {
  status: TrafficLightStatus;
  label?: string;
  compact?: boolean;
}

/**
 * Clean, unboxed semantic traffic-light indicator (no pill capsules, never hue-only).
 */
export function TrafficLightIndicator({
  status,
  label,
  compact = false,
}: TrafficLightIndicatorProps) {
  const cfg = getTrafficLightConfig(status);
  const displayLabel = label ?? cfg.label;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
        compact ? 'text-xs' : 'text-xs font-medium'
      } ${cfg.textClass}`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-2 w-2 shrink-0 rounded-full ${cfg.dotClass}`}
      />
      <span>{displayLabel}</span>
    </span>
  );
}
