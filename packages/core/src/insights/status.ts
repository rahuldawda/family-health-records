// S5-B6 (STORY-074, STORY-026 AC-2; team lead decision O5 = B): High, Low or In range for one value, from the report's own printed flag, else the range
// printed on the same report. Never a population range and never a dictionary range: this module imports neither. Pure, no I/O, nothing is logged here.

export type RangeStatus = 'high' | 'low' | 'in_range' | 'no_range';

export interface StatusInput {
  /** The flag as the report printed it ('H', 'L'), or null/empty when none. */
  flag: string | null | undefined;
  /** The value, in the same unit as refLow and refHigh (the row's own unit_normalised). */
  value: number | null | undefined;
  refLow: number | null | undefined;
  refHigh: number | null | undefined;
}

export interface StatusResult {
  status: RangeStatus;
  /** True when the printed flag was not one this module knows: the status is `no_range` and the caller may log the code UNKNOWN_FLAG_CODE (never the flag text). */
  unknownFlag: boolean;
}

/** Registered in packages/core/src/log-codes.json (errorCodes). */
export const UNKNOWN_FLAG_CODE = 'range_flag_unknown';

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function statusDetail(i: StatusInput): StatusResult {
  const raw = typeof i.flag === 'string' ? i.flag.trim() : '';
  if (raw !== '') {
    const f = raw.toUpperCase();
    if (f === 'H') return { status: 'high', unknownFlag: false };
    if (f === 'L') return { status: 'low', unknownFlag: false };
    return { status: 'no_range', unknownFlag: true };
  }
  if (!finite(i.value)) return { status: 'no_range', unknownFlag: false };
  const hasLow = finite(i.refLow);
  const hasHigh = finite(i.refHigh);
  if (!hasLow && !hasHigh) return { status: 'no_range', unknownFlag: false };
  if (hasHigh && i.value > (i.refHigh as number)) return { status: 'high', unknownFlag: false };
  if (hasLow && i.value < (i.refLow as number)) return { status: 'low', unknownFlag: false };
  return { status: 'in_range', unknownFlag: false };
}

export const statusOf = (i: StatusInput): RangeStatus => statusDetail(i).status;
