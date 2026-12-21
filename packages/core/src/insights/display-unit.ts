// S5-B6 (STORY-094, STORY-026 AC-7): the unit and the decimals a value is shown in. Pure, no I/O, nothing is logged. Every factor and formula comes from the marker
// dictionary through extraction/units.ts; no number about a marker is typed here. The stored value is never changed: only the string that is shown.
//
// Rounding (team lead, 21 Dec 2026; dictionary conventions.display_decimals):
//  1. display_decimals on the entry, where set, wins (half away from zero), for a value in the entry's canonical unit;
//  2. otherwise a value shown in the unit it was printed in keeps exactly the decimals the report printed;
//  3. otherwise (converted) it shows as many significant figures as the printed value, at least 3.
import { entryOf, foldUnit, normaliseValue, parseUnit, type AcceptedUnit, type DictEntry } from '../extraction/units.ts';

export interface DisplayRow {
  marker_code: string | null;
  value_original: string | null;
  unit_original: string | null;
  value_normalised: number | null;
  unit_normalised: string | null;
}

export interface DisplayValue {
  /** The text to show: rounded for display, or the value as printed. Never used for storage or arithmetic. */
  value: string;
  /** The unit to show next to it. */
  unit: string | null;
  /** The unrounded number in `unit`, for placing a point on a chart. Null when the value is shown as reported (it cannot be plotted with the others). */
  amount: number | null;
  /** The original value and unit exactly as stored: "Reported as <value> <unit>" (STORY-094 AC2). */
  reported: { value: string | null; unit: string | null };
  /** True when the value is shown as reported because the app could not convert it (unknown marker, unit not accepted, unreadable number). It goes to review (AC5). */
  review: boolean;
  /** True when the shown number is a conversion of the printed one. */
  converted: boolean;
}

const MG_DL = 'mg/dl';

const identityRow = (e: DictEntry): AcceptedUnit | undefined =>
  e.accepted_units.find((u) => u.factor_to_canonical === 1 && /^canonical/.test(u.derivation)) ?? e.accepted_units.find((u) => u.unit === e.canonical_unit && u.factor_to_canonical === 1);

/** The unit values of this marker are shown in by default: mg/dL where the entry lists it, else its canonical unit (STORY-094 AC1, AC3). Null for an unknown marker. */
export function defaultDisplayUnit(markerCode: string | null | undefined): string | null {
  const e = markerCode ? entryOf(markerCode) : undefined;
  if (!e) return null;
  return e.accepted_units.find((u) => foldUnit(u.unit) === MG_DL)?.unit ?? identityRow(e)?.unit ?? null;
}

// ---- decimal-string rounding: half away from zero on the shortest decimal form of the number, so 6.05 gives 6.1 and 1.005 gives 1.01 (no binary float error) ----

function expand(x: number): { digits: string; point: number } {
  const s = Math.abs(x).toString();
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(s);
  if (!m) return { digits: '0', point: 1 };
  const mi = m[1] ?? '0'; const mf = m[2] ?? ''; const exp = m[3] ? Number(m[3]) : 0;
  let digits = mi + mf; let point = mi.length + exp;
  if (point <= 0) { digits = '0'.repeat(1 - point) + digits; point = 1; }
  else if (point > digits.length) digits += '0'.repeat(point - digits.length);
  return { digits, point };
}

/** x rounded half away from zero to `decimals` places (negative: tens, hundreds), written with exactly that many decimals. */
export function roundHalfAway(x: number, decimals: number): string {
  if (!Number.isFinite(x)) return '';
  const { digits, point } = expand(x);
  const keep = point + decimals;
  let n = 0n;
  if (keep >= digits.length) n = BigInt(digits + '0'.repeat(keep - digits.length));
  else if (keep >= 0) n = BigInt(digits.slice(0, keep) || '0') + ((digits[keep] ?? '0') >= '5' ? 1n : 0n);
  let body: string;
  if (decimals > 0) {
    const t = n.toString().padStart(decimals + 1, '0');
    body = `${t.slice(0, -decimals)}.${t.slice(-decimals)}`;
  } else body = n.toString() + '0'.repeat(-decimals);
  const zero = /^[0.]*$/.test(body);
  return x < 0 && !zero ? `-${body}` : body;
}

/** x with `figures` significant figures, half away from zero, keeping trailing zeros after the point. */
export function roundSignificant(x: number, figures: number): string {
  if (x === 0 || !Number.isFinite(x)) return x === 0 ? '0' : '';
  const { digits, point } = expand(x);
  const first = digits.search(/[1-9]/);
  const lead = point - first - 1; // power of ten of the first significant digit
  return roundHalfAway(x, figures - 1 - lead);
}

/** Significant figures of a printed number, as printed: leading zeros never count, trailing zeros do. */
export function printedFigures(printed: string): number {
  const t = printed.trim().replace(/^[+-]/, '').replace('.', '');
  const stripped = t.replace(/^0+/, '');
  return stripped === '' ? 1 : stripped.length;
}

/** Decimals the report printed ("5.60" is 2, "212" is 0). */
export function printedDecimals(printed: string): number {
  const dot = printed.trim().indexOf('.');
  return dot < 0 ? 0 : printed.trim().length - dot - 1;
}

/** A number in the marker's canonical unit expressed in `unit` (default: the display unit), by the dictionary's multiplicative factor only. Null when the dictionary has no such factor. */
export function fromCanonical(markerCode: string, canonical: number, unit?: string): number | null {
  const e = entryOf(markerCode);
  const canon = e ? identityRow(e) : undefined;
  const to = unit ?? defaultDisplayUnit(markerCode);
  const row = e && to ? e.accepted_units.find((u) => foldUnit(u.unit) === foldUnit(to)) : undefined;
  if (!e || !canon || !row || !Number.isFinite(canonical)) return null;
  if (foldUnit(row.unit) === foldUnit(canon.unit)) return canonical;
  return row.factor_to_canonical !== null && row.factor_to_canonical > 0 ? canonical / row.factor_to_canonical : null;
}

const asReported = (row: DisplayRow, review: boolean): DisplayValue => ({
  value: row.value_original ?? '', unit: row.unit_original, amount: null, reported: { value: row.value_original, unit: row.unit_original }, review, converted: false,
});

/**
 * The text and unit to show for one stored value. `opts.unit` picks another unit the dictionary lists for the marker (default: mg/dL where listed, else the canonical unit).
 * A marker, unit or number the dictionary cannot handle is shown as reported (`review` true for a number that should have converted), never converted silently.
 */
export function displayValue(row: DisplayRow, opts: { unit?: string } = {}): DisplayValue {
  const e = row.marker_code ? entryOf(row.marker_code) : undefined;
  if (!e || row.value_original === null) return asReported(row, true);
  const n = normaliseValue({ markerCode: e.code, value: row.value_original, unit: row.unit_original });
  if (n.reason === 'kept_as_printed') return asReported(row, false);
  if (n.reason !== 'ok' || n.value_normalised === null || n.unit_normalised === null) return asReported(row, true);

  const printed = row.value_original.trim();
  const canonRow = identityRow(e);
  const target = opts.unit ? e.accepted_units.find((u) => foldUnit(u.unit) === foldUnit(opts.unit as string)) : undefined;
  if (opts.unit && !target) return asReported(row, true);
  const targetUnit = target?.unit ?? defaultDisplayUnit(e.code) ?? n.unit_normalised;
  const targetRow = e.accepted_units.find((u) => u.unit === targetUnit);
  const sourceUnit = parseUnit(row.unit_original ?? '', e.code);
  const sourceRow = e.accepted_units.find((u) => u.unit === sourceUnit);
  if (!targetRow || !sourceRow) return asReported(row, true);

  // the canonical value: the stored one when it is in the canonical unit, else what the dictionary gives for the printed number
  const canonical = row.value_normalised !== null && Number.isFinite(row.value_normalised) && row.unit_normalised !== null && foldUnit(row.unit_normalised) === foldUnit(n.unit_normalised)
    ? row.value_normalised : n.value_normalised;
  const targetIsCanonical = canonRow !== undefined && foldUnit(targetRow.unit) === foldUnit(canonRow.unit);
  let shown: number;
  if (targetIsCanonical) shown = canonical;
  else if (targetRow.factor_to_canonical !== null && targetRow.factor_to_canonical > 0) shown = canonical / targetRow.factor_to_canonical; // the dictionary has no inverse for a formula: refused below
  else return asReported(row, true);

  const sameNumber = sourceRow.factor_to_canonical !== null && sourceRow.factor_to_canonical === targetRow.factor_to_canonical;
  const decimals = (e as unknown as { display_decimals?: number }).display_decimals;
  let text: string;
  if (typeof decimals === 'number' && targetIsCanonical) text = roundHalfAway(shown, decimals);
  else if (sameNumber) text = printed;
  else text = roundSignificant(shown, Math.max(3, printedFigures(printed)));
  return { value: text, unit: targetRow.unit, amount: shown, reported: { value: row.value_original, unit: row.unit_original }, review: false, converted: !sameNumber };
}
