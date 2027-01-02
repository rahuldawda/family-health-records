// S5-B6 (STORY-094): the unit and the digits a value is shown in. Pure, no I/O, nothing is logged. Every factor and formula comes from the marker dictionary through
// extraction/units.ts (the stored `value_normalised` is that conversion); no number about a marker is typed here. The stored value is never changed: only the text shown.
//
// Rounding (team lead, 21 Dec 2026; dictionary conventions.display_decimals):
//  1. `display_decimals` on the entry, where set, wins (half away from zero), for a value in the entry's canonical unit;
//  2. otherwise a value shown in the unit it was printed in keeps exactly the decimals the report printed;
//  3. otherwise (converted) it shows as many significant figures as the printed value, at least 3.
import { ungrouped } from '../extraction/parse.ts';
import { entryOf, foldUnit, normaliseValue, parseUnit, type AcceptedUnit, type DictEntry } from '../extraction/units.ts';

export interface DisplayInput {
  marker_code: string | null;
  value_original: string | null;
  unit_original: string | null;
  value_normalised: number | null;
  unit_normalised: string | null;
  /** STORY-125: an own test is shown as printed. */
  own_test_name?: string | null;
}

export interface DisplayValue {
  /** The stored normalised number (never rounded), or null when the value is shown as reported. */
  value: number | null;
  /** The text to show (rounded for reading). */
  text: string;
  unit: string;
  /** "Reported as <text> <unit>": the value and unit exactly as stored from the report (STORY-094 AC2). */
  reported: { text: string; unit: string };
  /** True when the unit shown is not the unit printed. */
  converted: boolean;
  /** True when the value could not be converted: it is shown as reported and goes to review (AC5). */
  review: boolean;
}

const MG_DL = 'mg/dl';

const identityRow = (e: DictEntry): AcceptedUnit | undefined =>
  e.accepted_units.find((u) => u.factor_to_canonical === 1 && /^canonical/.test(u.derivation)) ?? e.accepted_units.find((u) => u.unit === e.canonical_unit && u.factor_to_canonical === 1);

// ---- decimal-string rounding: half away from zero on the shortest decimal form of the number, so 6.05 gives 6.1 and 1.005 gives 1.01 (no binary float error) ----

function expand(x: number): { digits: string; point: number } {
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(Math.abs(x).toString());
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
  return x < 0 && !/^[0.]*$/.test(body) ? `-${body}` : body;
}

/** x with `figures` significant figures, half away from zero, keeping trailing zeros after the point. */
function roundSignificant(x: number, figures: number): string {
  if (x === 0) return '0';
  const { digits, point } = expand(x);
  const first = digits.search(/[1-9]/);
  return roundHalfAway(x, figures - 1 - (point - first - 1));
}

/** Digits from the first non-zero digit to the last digit of a printed number: '0.9' 1, '5.2' 2, '180' 3, '5.20' 3, '0.05' 1, '1000' 4. */
export function significantFigures(printed: string): number {
  const stripped = printed.trim().replace(/^[+-]/, '').replace('.', '').replace(/^0+/, '');
  return stripped === '' ? 1 : stripped.length;
}

const printedDecimals = (printed: string): number => { const t = printed.trim(); const dot = t.indexOf('.'); return dot < 0 ? 0 : t.length - dot - 1; };

/** The text of a number for reading, by the rounding rule above. */
export function formatDisplay(value: number, o: { printed: string; converted: boolean; displayDecimals?: number | null }): string {
  if (typeof o.displayDecimals === 'number') return roundHalfAway(value, o.displayDecimals);
  if (o.converted) return roundSignificant(value, Math.max(3, significantFigures(o.printed)));
  return roundHalfAway(value, printedDecimals(o.printed));
}

const asReported = (row: DisplayInput, review: boolean): DisplayValue => {
  const text = row.value_original ?? ''; const unit = row.unit_original ?? '';
  return { value: null, text, unit, reported: { text, unit }, converted: false, review };
};

/** The unit values of a marker are shown in: mg/dL where the entry lists it, else its canonical unit (STORY-094 AC1, AC3). Null for an unknown marker. */
export function displayUnitOf(markerCode: string | null): string | null {
  const e = markerCode ? entryOf(markerCode) : undefined;
  if (!e) return null;
  return e.accepted_units.find((u) => foldUnit(u.unit) === MG_DL)?.unit ?? identityRow(e)?.unit ?? null;
}

/**
 * What to show for one stored value. A marker, unit or number the dictionary cannot handle is shown as reported (`review` true when it should have converted),
 * never converted silently. A text result (Trace, Positive) is shown as printed and is not a review.
 */
export function displayValue(row: DisplayInput): DisplayValue {
  const e = row.marker_code ? entryOf(row.marker_code) : undefined;
  // an own test (STORY-125): as printed, in the printed unit. Nothing is converted, so nothing is missing either
  if (!row.marker_code && row.own_test_name && row.value_original !== null) {
    const n = Number(ungrouped(row.value_original.trim()));
    return { ...asReported(row, false), value: row.value_normalised !== null && row.value_original.trim() !== '' && Number.isFinite(n) ? row.value_normalised : null };
  }
  if (!e || row.value_original === null) return asReported(row, true);
  // the printed digits without their separators, for arithmetic; the text shown stays as printed
  const printed = ungrouped(row.value_original.trim());
  const n = normaliseValue({ markerCode: e.code, value: printed, unit: row.unit_original });
  if (n.reason === 'kept_as_printed') return asReported(row, false);
  if ((n.reason === 'no_canonical_unit' || n.reason === 'unit_not_listed') && e.canonical_unit) {
    // unitless markers (ratios, pH, counts per field): no accepted row is spelt like the canonical unit, yet a value printed in the canonical unit, or in a unit the entry lists
    // with factor 1, is already in it: shown as printed, in the canonical unit, with no conversion
    const listed = e.accepted_units.find((u) => u.unit === parseUnit(row.unit_original ?? '', e.code));
    if (row.unit_original === e.canonical_unit || (listed && listed.factor_to_canonical === 1)) {
      const printedText = row.value_original;
      return { value: Number(printed), text: printedText, unit: e.canonical_unit, reported: { text: printedText, unit: row.unit_original ?? '' }, converted: false, review: false };
    }
  }
  if (n.reason !== 'ok' || n.value_normalised === null || n.unit_normalised === null) return asReported(row, true);

  const targetUnit = displayUnitOf(e.code);
  const target = e.accepted_units.find((u) => u.unit === targetUnit);
  const sourceUnit = parseUnit(row.unit_original ?? '', e.code);
  const source = e.accepted_units.find((u) => u.unit === sourceUnit);
  const canon = identityRow(e);
  if (!target || !source || !canon) return asReported(row, true);

  // the stored number when it is in the canonical unit, else what the dictionary gives for the printed number
  const stored = row.value_normalised !== null && Number.isFinite(row.value_normalised) && row.unit_normalised !== null && foldUnit(row.unit_normalised) === foldUnit(canon.unit) ? row.value_normalised : n.value_normalised;
  let shown: number;
  if (foldUnit(target.unit) === foldUnit(canon.unit)) shown = stored;
  else if (target.factor_to_canonical !== null && target.factor_to_canonical > 0) shown = stored / target.factor_to_canonical;
  else return asReported(row, true);

  // a ratio or pH has no unit, so an empty printed unit and the stored word are the same number, not a conversion
  const converted = !e.unitless && foldUnit(source.unit) !== foldUnit(target.unit);
  // the same factor under another spelling (mg/100ml for mg/dL) changes no digit: the printed digits stay
  const sameNumber = source.factor_to_canonical !== null && source.factor_to_canonical === target.factor_to_canonical;
  const decimals = (e as unknown as { display_decimals?: number }).display_decimals;
  const atCanonical = foldUnit(target.unit) === foldUnit(canon.unit);
  const formatted = formatDisplay(shown, { printed, converted: converted && !sameNumber, displayDecimals: atCanonical && typeof decimals === 'number' ? decimals : null });
  // the same number keeps the separators it was printed with ("1,50,000")
  const text = printed !== row.value_original.trim() && Number(formatted) === Number(printed) ? row.value_original.trim() : formatted;
  return { value: shown, text, unit: target.unit, reported: { text: row.value_original, unit: row.unit_original ?? '' }, converted, review: false };
}
