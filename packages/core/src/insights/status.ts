// S5-B6 (STORY-074, STORY-026 AC-2; team lead decision O5 = B): High, Low or In range for one value, from the report's own printed flag, else the range printed on the same
// report. Never a population range and never a dictionary range: this module imports neither. Pure, no I/O. Nothing is logged here: an unknown flag is reported to `onCode`
// (H and HH are high, L and LL low, N means the range decides; any other word is reported to `onCode` and the printed range decides) as one registered event code, never with the flag or the value.

export type Status = 'high' | 'low' | 'in_range' | 'no_range';

export interface StatusInput {
  /** The flag as the report printed it ('H', 'L'), or null or empty when none. */
  flag: string | null;
  /** The value, in the same unit as refLow and refHigh (the row's own unit). */
  value: number | null;
  refLow: number | null;
  refHigh: number | null;
  /** The range as printed ("< 200", "> 40", "13 - 17"): a strict "<" or ">" makes that bound exclusive (200 against "< 200" is high). Optional. */
  refText?: string | null;
}

/** Registered in packages/core/src/log-codes.json (events). */
export const UNKNOWN_STATUS_CODE = 'chart_status_unknown';

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function statusOf(i: StatusInput, onCode?: (code: string) => void): Status {
  const raw = typeof i.flag === 'string' ? i.flag.trim().toUpperCase() : '';
  if (raw === 'H' || raw === 'HH') return 'high';
  if (raw === 'L' || raw === 'LL') return 'low';
  if (raw !== '' && raw !== 'N') {
    // an unknown word is reported (no flag text, no value) and the printed range decides
    try { onCode?.(UNKNOWN_STATUS_CODE); } catch { /* a failing sink never breaks the chart */ }
  }
  if (!finite(i.value)) return 'no_range';
  const hasLow = finite(i.refLow);
  const hasHigh = finite(i.refHigh);
  if (!hasLow && !hasHigh) return 'no_range';
  const text = typeof i.refText === 'string' ? i.refText : '';
  const strictHigh = hasHigh && !hasLow && /^\s*<(?!=)\s*[\d.]+\s*\S{0,12}\s*$/.test(text);
  const strictLow = hasLow && !hasHigh && /^\s*>(?!=)\s*[\d.]+\s*\S{0,12}\s*$/.test(text);
  if (hasHigh && (strictHigh ? i.value >= (i.refHigh as number) : i.value > (i.refHigh as number))) return 'high';
  if (hasLow && (strictLow ? i.value <= (i.refLow as number) : i.value < (i.refLow as number))) return 'low';
  return 'in_range';
}
