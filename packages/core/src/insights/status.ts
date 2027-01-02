// S5-B6 (STORY-074, STORY-026 AC-2; team lead decision O5 = B): High, Low or In range for one value, from the report's own printed flag, else the range printed on the same
// report. Never a population range and never a dictionary range: this module imports neither. Pure, no I/O. Nothing is logged here: an unknown flag is reported to `onCode`
// (H and HH are high, L and LL low, N means the range decides; any other word is reported to `onCode` and the printed range decides) as one registered event code, never with the flag or the value.

/** 'unclear' is only ever a result printed with a sign: a range is printed, and the sign does not say which side of it the result is (SIGNED-VALUES.md section 1). */
export type Status = 'high' | 'low' | 'in_range' | 'no_range' | 'unclear';

/** A value printed with a sign: "<50" is `{ '<', 50 }`, "≥ 100" is `{ '>=', 100 }`. */
export type Bound = '<' | '<=' | '>' | '>=';

export interface StatusInput {
  /** The flag as the report printed it ('H', 'L'), or null or empty when none. */
  flag: string | null;
  /** The value, in the same unit as refLow and refHigh (the row's own unit). */
  value: number | null;
  /** Set when `value` is only a limit of the result ("<50"): the status is then given only when every result it allows has it. */
  bound?: Bound | null;
  refLow: number | null;
  refHigh: number | null;
  /** The range as printed ("< 200", "> 40", "13 - 17"): a strict "<" or ">" makes that bound exclusive (200 against "< 200" is high). Optional. */
  refText?: string | null;
  /** The row's own unit as printed. A range that ends in it ("below 11000 cells/cu mm") reads as the limit alone, spaces in the unit and all. */
  unit?: string | null;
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
  if (i.bound) {
    const s = boundedStatus(i.value, i.bound, i);
    const printed = finite(i.refLow) || finite(i.refHigh) || oneLine(i.refText) !== '';
    return s === 'no_range' && printed ? 'unclear' : s;
  }
  const hasLow = finite(i.refLow);
  const hasHigh = finite(i.refHigh);
  if (!hasLow && !hasHigh) return 'no_range';
  const limit = limitWord(i);
  const strictHigh = limit === 'under';
  const strictLow = limit === 'over';
  if (hasHigh && (strictHigh ? i.value >= (i.refHigh as number) : i.value > (i.refHigh as number))) return 'high';
  if (hasLow && (strictLow ? i.value <= (i.refLow as number) : i.value < (i.refLow as number))) return 'low';
  return 'in_range';
}

/** How a range with one limit is said: "under" and "over" leave the number itself outside, "up to" and "or over" have it inside. Null with two limits or none. */
export type LimitWord = 'under' | 'upTo' | 'over' | 'orOver';
/** The one rule for the status of a value that stands exactly on a limit and for the words of that limit, so that "under 100" never stands beside "In range" for 100. */
export function limitWord(i: Pick<StatusInput, 'refLow' | 'refHigh' | 'refText' | 'unit'>): LimitWord | null {
  const hasLow = finite(i.refLow); const hasHigh = finite(i.refHigh);
  if (hasLow === hasHigh) return null;
  const text = limitText(i.refText, i.unit);
  if (hasHigh) return SIGN_STRICT_UPPER.test(text) || WORDS_UPPER.test(text) ? 'under' : 'upTo';
  return SIGN_STRICT_LOWER.test(text) || WORDS_LOWER.test(text) ? 'over' : 'orOver';
}

// The range text is trimmed and its runs of spaces made one before any pattern reads it, so no pattern runs over a long stretch of spaces.
const oneLine = (text: string | null | undefined): string => (typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '');
// units compared without case or spaces, micro and mu as "u" (this module imports no unit or dictionary module)
const squash = (s: string): string => s.toLowerCase().replace(/[\u00b5\u03bc]/g, 'u').replace(/\s+/g, '');
/** The range text without the row's own unit at its end; a range is short, so a longer text is left as it is. */
function limitText(refText: string | null | undefined, unit: string | null | undefined): string {
  const text = oneLine(refText);
  const own = typeof unit === 'string' ? squash(unit) : '';
  if (own === '' || text.length > 80) return text;
  // the unit follows a space, or stands against the number ("11000/cu mm")
  for (let at = 1; at < text.length; at++) if (/[\d ]/.test(text[at - 1]!) && squash(text.slice(at)) === own) return text.slice(0, at).trimEnd();
  return text;
}
// the whole text is one limit: "< 100", "<= 5 mg/dL", "Up to 40", "below 40 mg/dL". Anything else (a two-sided range, other words) does not say there is no other limit
const ONLY_UPPER = /^(?:(?:<=?|≤|up ?to) ?|(?:below|less than) )[\d.]+(?: [^ ]{1,12}|[^ \d.-][^ ]{0,11})?$/i;
const ONLY_LOWER = /^(?:(?:>=?|≥) ?|(?:above|more than) )[\d.]+(?: [^ ]{1,12}|[^ \d.-][^ ]{0,11})?$/i;
// strict limits, where the number itself is outside: the sign "<" or ">" alone, and the four range words when they are the whole text with at most a unit ("up to" includes its number)
const SIGN_STRICT_UPPER = /^<(?!=) ?[\d.]+ ?[^ ]{0,12}$/;
const SIGN_STRICT_LOWER = /^>(?!=) ?[\d.]+ ?[^ ]{0,12}$/;
const WORDS_UPPER = /^(?:below|less than) [\d.]+(?: ?[^ \d.-][^ ]{0,11})?$/i;
const WORDS_LOWER = /^(?:above|more than) [\d.]+(?: ?[^ \d.-][^ ]{0,11})?$/i;
const STRICT_UPPER = /^<(?!=)/;

/** "<x" or ">x" against the printed range: a status only when it is certain. A lower limit of 0 counts as none; that there is no limit on a side needs a one-sided printed range. */
function boundedStatus(x: number, bound: Bound, i: StatusInput): Status {
  const low = finite(i.refLow) && i.refLow !== 0 ? i.refLow : null;
  const high = finite(i.refHigh) ? i.refHigh : null;
  const text = limitText(i.refText, i.unit);
  const bothPrinted = finite(i.refLow) && high !== null;
  const strictHigh = !finite(i.refLow) && (STRICT_UPPER.test(text) || WORDS_UPPER.test(text));
  const strictLow = high === null && WORDS_LOWER.test(text);
  if (bound === '<' || bound === '<=') {
    if (low !== null) return (bound === '<' || strictLow ? x <= low : x < low) ? 'low' : 'no_range';
    if (high === null || !(bothPrinted || ONLY_UPPER.test(text))) return 'no_range';
    return x < high || (x === high && (bound === '<' || !strictHigh)) ? 'in_range' : 'no_range';
  }
  if (high !== null) return (bound === '>' ? x >= high : x > high || (x === high && strictHigh)) ? 'high' : 'no_range';
  if (low === null || !ONLY_LOWER.test(text)) return 'no_range';
  return (bound === '>' ? x >= low : x > low) ? 'in_range' : 'no_range';
}
