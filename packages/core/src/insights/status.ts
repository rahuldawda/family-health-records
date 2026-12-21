// S5-B6 (STORY-074, STORY-026 AC-2; team lead decision O5 = B): High, Low or In range for one value, from the report's own printed flag, else the range printed on the same
// report. Never a population range and never a dictionary range: this module imports neither. Pure, no I/O. Nothing is logged here: an unknown flag is reported to `onCode`
// as one registered event code, never with the flag or the value.

export type Status = 'high' | 'low' | 'in_range' | 'no_range';

export interface StatusInput {
  /** The flag as the report printed it ('H', 'L'), or null or empty when none. */
  flag: string | null;
  /** The value, in the same unit as refLow and refHigh (the row's own unit). */
  value: number | null;
  refLow: number | null;
  refHigh: number | null;
}

/** Registered in packages/core/src/log-codes.json (events). */
export const UNKNOWN_STATUS_CODE = 'chart_status_unknown';

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function statusOf(i: StatusInput, onCode?: (code: string) => void): Status {
  const raw = typeof i.flag === 'string' ? i.flag.trim().toUpperCase() : '';
  if (raw === 'H') return 'high';
  if (raw === 'L') return 'low';
  if (raw !== '') {
    try { onCode?.(UNKNOWN_STATUS_CODE); } catch { /* a failing sink never breaks the chart */ }
    return 'no_range';
  }
  if (!finite(i.value)) return 'no_range';
  const hasLow = finite(i.refLow);
  const hasHigh = finite(i.refHigh);
  if (!hasLow && !hasHigh) return 'no_range';
  if (hasHigh && i.value > (i.refHigh as number)) return 'high';
  if (hasLow && i.value < (i.refLow as number)) return 'low';
  return 'in_range';
}
