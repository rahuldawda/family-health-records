// S5-A2 (STORY-012): text-layer pages in, values out: parse, match (S5-A1), normalise (S5-A1), score and route. Pure; nothing is logged (a log line here could carry a name or a value).
// A page that cannot be read yields no values and is listed in `unreadable`; the others continue.
import { confidenceOf, type ConfidenceFeatures } from './confidence.ts';
import { emptyState, readPage, type Box, type ParsedRow, type PositionedText } from './parse.ts';
import { routeValue, shippedThresholds, type Source, type Thresholds } from './route.ts';
import { dictEntries, entryOf, foldUnit, normaliseValue, parseUnit } from './units.ts';

export interface ExtractedValue {
  raw_text: string; raw_name: string; marker_code: string | null;
  value_original: string; value: number | null; qualifier: ParsedRow['qualifier'];
  unit_original: string | null; value_normalised: number | null; unit_normalised: string | null;
  ref_range_text: string | null; ref_low: number | null; ref_high: number | null; flag: 'H' | 'L' | null;
  confidence: number; page: number; bbox: Box; value_bbox: Box; panel: string | null;
  source: Source; origin: 'parser'; verification_status: 'auto_accepted' | 'pending'; chart_eligible: boolean; review: boolean; loinc: string | null;
}
export interface ExtractOptions { thresholds?: Thresholds; source?: Source }

// The dictionary's own magnitude rule (entry WBC, id wbc-unit-magnitude): "Value 4-11 with 10^3/uL or 10^9/L unit is x1000; value in thousands with /cumm unit is invalid and goes to review."
// Read from its text at run time, so no medical number is written in this file. If the text stops matching, no value is called implausible by it (the thresholds are null until O1 anyway).
interface MagnitudeRule { code: string; low: number; high: number; wholeUnit: string }
const MAGNITUDE: MagnitudeRule | null = (() => {
  for (const e of dictEntries) for (const r of e.context_rules as { id?: string; description?: string }[]) {
    if (r.id !== 'wbc-unit-magnitude' || !r.description) continue;
    const m = /Value (\d+(?:\.\d+)?)-(\d+(?:\.\d+)?) with \S+ or \S+ unit is x\d+; value in thousands with (\S+) unit is invalid/.exec(r.description);
    if (m) return { code: e.code, low: Number(m[1]), high: Number(m[2]), wholeUnit: m[3]! };
  }
  return null;
})();

function unitFeature(row: ParsedRow): ConfidenceFeatures['unit'] {
  const e = row.marker_code ? entryOf(row.marker_code) : undefined;
  if (!e) return row.unit_text === null ? 'missing' : 'unrecognised';
  if (e.value_type !== 'numeric' && row.value === null) return 'recognised'; // a graded or text result has no unit to check
  if (row.unit_text === null) return e.accepted_units.some((u) => u.unit === '') ? 'recognised' : 'missing';
  return parseUnit(row.unit_text, e.code) !== null ? 'recognised' : 'unrecognised';
}
function flagFeature(row: ParsedRow): ConfidenceFeatures['flag'] {
  if (row.value === null || (row.ref_low === null && row.ref_high === null)) return 'unknown';
  const computed = row.ref_high !== null && row.value > row.ref_high ? 'H' : row.ref_low !== null && row.value < row.ref_low ? 'L' : null;
  return computed === row.flag_printed ? 'agree' : 'disagree';
}

function valueOf(row: ParsedRow, source: Source, thresholds: Thresholds): ExtractedValue {
  const code = row.marker_code;
  const norm = code
    ? normaliseValue({ markerCode: code, value: row.value !== null ? String(row.value) : row.value_text, unit: row.unit_text, refLow: row.ref_low, refHigh: row.ref_high })
    : null;
  const implausible = !!MAGNITUDE && code === MAGNITUDE.code && row.value !== null && row.unit_text !== null && foldUnit(row.unit_text) === foldUnit(MAGNITUDE.wholeUnit)
    && row.value >= MAGNITUDE.low && row.value <= MAGNITUDE.high;
  const dict: ConfidenceFeatures['dict'] = code === null ? (row.match.suggestion !== null ? 'fuzzy' : 'none')
    : row.match.reason === 'printed_name' ? (row.match.misspelling ? 'misspelling' : 'exact') : 'context';
  const unit = unitFeature(row);
  const confidence = confidenceOf({
    source, ocr: 1, dict, unit, range: row.ref_low !== null || row.ref_high !== null ? 'parsed' : row.ref_range_text !== null ? 'unparsed' : 'none',
    flag: flagFeature(row), plausibility: implausible ? 'implausible' : 'ok',
  });
  const routed = routeValue({ origin: 'parser', source, confidence, marker_code: code, unit_recognised: unit === 'recognised', plausible: !implausible }, thresholds);
  // a "<0.5" or ">2000" result is a bound, not a measurement: it is never charted without a person looking at it
  const accepted = routed.verification_status === 'auto_accepted' && row.qualifier === null;
  return {
    raw_text: row.raw_text, raw_name: row.raw_name, marker_code: code, value_original: row.value_text, value: row.value, qualifier: row.qualifier,
    unit_original: row.unit_text, value_normalised: norm?.value_normalised ?? null, unit_normalised: norm?.unit_normalised ?? null,
    ref_range_text: row.ref_range_text, ref_low: row.ref_low, ref_high: row.ref_high, flag: row.flag_printed, confidence, page: row.page, bbox: row.bbox, value_bbox: row.value_bbox, panel: row.panel,
    source, origin: 'parser', verification_status: accepted ? 'auto_accepted' : 'pending', chart_eligible: accepted, review: !accepted, loinc: norm?.loinc ?? null,
  };
}

/** Values of every readable page, in reading order, and the numbers of the pages that could not be read. */
export function parseDocument(pages: readonly PositionedText[], opts: ExtractOptions = {}): { values: ExtractedValue[]; unreadable: number[] } {
  const thresholds = opts.thresholds ?? shippedThresholds;
  const source = opts.source ?? 'digital';
  const values: ExtractedValue[] = []; const unreadable: number[] = [];
  let state = emptyState();
  (Array.isArray(pages) ? pages : []).forEach((page, index) => {
    const read = readPage(page, state);
    if (!read) { unreadable.push(page && typeof page === 'object' && Number.isFinite((page as PositionedText).page) ? (page as PositionedText).page : index + 1); return; }
    state = read.state;
    for (const row of read.rows) values.push(valueOf(row, source, thresholds));
  });
  return { values, unreadable };
}

export function extractValues(pages: readonly PositionedText[], opts: ExtractOptions = {}): ExtractedValue[] {
  return parseDocument(pages, opts).values;
}
