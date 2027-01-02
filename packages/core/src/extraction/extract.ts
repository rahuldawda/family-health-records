// S5-A2 (STORY-012): text-layer pages in, values out: parse, match (S5-A1), normalise (S5-A1), score and route. Pure; nothing is logged (a log line here could carry a name or a value).
// A page that cannot be read yields no values and is listed in `unreadable`; the others continue.
import { onPicture, pageSource, type DocumentMetadata, tooMuchToLayOver } from './text-source.ts';
import { holdReason, onStrictLimit, rangeInWords, rangeWithUnit, type HoldReason } from './auto-accept-gate.ts';
import { confidenceOf, type ConfidenceFeatures } from './confidence.ts';
import { cutAtPageBreak, emptyState, rangeRunsOnTop, readPage, type Box, type OpenRange, type ParsedRow, type PositionedText } from './parse.ts';
import { sampleOfRow, type PrintedSample } from './sample.ts';
import type { FileHold, WaitReason } from './wait-reason.ts';
import { routeValue, shippedThresholds, type Source, type Thresholds } from './route.ts';
import plausibility from './plausibility.json' with { type: 'json' };
import possibleRanges from './possible-ranges.json' with { type: 'json' };
import { entryOf, foldUnit, normaliseValue, parseUnit } from './units.ts';

export interface ExtractedValue {
  raw_text: string; raw_name: string; marker_code: string | null;
  value_original: string; value: number | null; qualifier: ParsedRow['qualifier'];
  unit_original: string | null; value_normalised: number | null; unit_normalised: string | null;
  ref_range_text: string | null; ref_low: number | null; ref_high: number | null; flag: 'H' | 'L' | null;
  confidence: number; page: number; bbox: Box; value_bbox: Box; panel: string | null; /** sample.ts */ printed_sample?: PrintedSample;
  /** why a value needs a person even if its score is high: an unreadable number, a reversed range, a value that looks like a unit slip, or a bound; null otherwise */
  review_reason: 'value_unreadable' | 'range_reversed' | 'unit_plausibility' | 'qualifier' | null;
  /** set when the dictionary's own flags keep this value from auto-accept whatever its score (auto-accept-gate.ts); null otherwise */
  hold: HoldReason | null;
  /** set when only the whole file shows why the value waits (values.ts, wait-reason.ts) */
  file_hold?: FileHold;
  /** what else speaks against the row when `hold` names something harmless; it changes the reason that is stored (wait-reason.ts) and never what is accepted */
  doubts?: WaitReason[];
  source: Source; origin: 'parser'; verification_status: 'auto_accepted' | 'pending'; chart_eligible: boolean; review: boolean; loinc: string | null;
}
export interface ExtractOptions { thresholds?: Thresholds; source?: Source; metadata?: DocumentMetadata; /** STORY-117: a line above a row that is not positively known holds it. The apps' read sets this. */ knownContext?: readonly string[] }

// plausibility.json names the markers whose unit can be a unit slip, and the unit that counts single cells. The cut-off is not written anywhere in this repository's code or data: it is the
// dictionary's own largest conversion factor for the marker (how many single cells one printed thousand is), so a value below it printed with a single-cell unit is probably a count in
// thousands. The file marks the rule as an open owner question. A row sent to review is always safe; nothing here is a reference range. The rule applies to every unit with the same
// conversion as the unit it names (/cumm, /uL, cells/cumm, /mm3, ...).
interface PlausibilityRule { marker: string; unitFamilyOf: string }
const PLAUSIBILITY: PlausibilityRule[] = ((plausibility as { rules?: unknown }).rules as PlausibilityRule[] | undefined) ?? [];
function cutOff(markerCode: string): number | null {
  const factors = (entryOf(markerCode)?.accepted_units ?? []).map((u) => u.factor_to_canonical).filter((f): f is number => f !== null);
  return factors.length > 0 ? Math.max(...factors) : null;
}
function sameFamily(markerCode: string, unitA: string, unitB: string): boolean {
  const e = entryOf(markerCode);
  const row = (u: string) => e?.accepted_units.find((x) => foldUnit(x.unit) === foldUnit(u));
  const a = row(unitA); const b = row(unitB);
  return !!a && !!b && a.factor_to_canonical === b.factor_to_canonical && a.formula === b.formula;
}
const implausibleByRule = (row: ParsedRow): boolean => row.marker_code !== null && row.value !== null && row.unit_text !== null
  && PLAUSIBILITY.some((r) => { const c = r.marker === row.marker_code ? cutOff(r.marker) : null; return c !== null && row.value! < c && sameFamily(r.marker, row.unit_text!, r.unitFamilyOf); });

// security M-D (possible-ranges.json, clinical data): a value is accepted on its own only inside its marker's possible range, in the range's unit. No range, another unit or no number:
// it waits. A range never changes or refuses a value.
const RANGES = possibleRanges.ranges as unknown as Record<string, { unit: string; low: number; high: number }>;
function rangeHold(code: string | null, value: number | null | undefined, unit: string | null | undefined): 'no_possible_range' | 'outside_possible_range' | null {
  const r = code === null ? undefined : RANGES[code];
  if (!r || value === null || value === undefined || unit !== r.unit) return 'no_possible_range';
  return value < r.low || value > r.high ? 'outside_possible_range' : null;
}
/** The tests whose printed blood range the possible limits can tell from another sample's (clinical specialist, 25 Dec 2026, clinical-s117-other-samples; figures UNVERIFIED). One constant. */
const IN_OTHER_SAMPLES: ReadonlySet<string> = new Set(['NA', 'K', 'CL', 'CREAT', 'UREA', 'URIC_ACID', 'GLU_FASTING', 'PROTEIN_TOTAL']);
/**
 * A second line only (STORY-117 H-A): a printed limit that is not possible for this marker in blood is the range of another sample (urine sodium 40 - 220). It cannot tell CSF sodium,
 * glucose or urea, urine or sweat chloride, urine glucose or a one-sided "< 3" fluid range: the sample and heading rules (known-context.ts, parse.ts) carry those.
 */
function printedRangeHold(code: string | null, low: number | null | undefined, high: number | null | undefined): 'outside_possible_range' | null {
  const r = code === null || !IN_OTHER_SAMPLES.has(code) ? undefined : RANGES[code];
  return r && ((typeof low === 'number' && low > 0 && low < r.low) || (typeof high === 'number' && high > r.high)) ? 'outside_possible_range' : null;
}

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

/** STORY-125: the doubts that `hold` can hide, because it names the first reason only: a number or range that is not possible, a unit this test does not have, a misspelt name, a printed H or L the numbers contradict. */
function hiddenDoubts(row: ParsedRow, norm: ReturnType<typeof normaliseValue> | null, unit: ConfidenceFeatures['unit']): WaitReason[] {
  const code = row.marker_code; const out: WaitReason[] = [];
  if (code === null) return out;
  if (rangeHold(code, norm?.value_normalised, norm?.unit_normalised) === 'outside_possible_range' || printedRangeHold(code, norm?.ref_low_normalised, norm?.ref_high_normalised)) out.push('outside_possible_range');
  if (unit !== 'recognised' && row.unit_text !== null) out.push('unit');
  if (row.match.misspelling || (row.flag_printed !== null && flagFeature(row) === 'disagree')) out.push('low_confidence');
  return out;
}

function valueOf(row: ParsedRow, source: Source, thresholds: Thresholds): ExtractedValue {
  const code = row.marker_code;
  const norm = code && !row.value_unreadable
    ? normaliseValue({ markerCode: code, value: row.value !== null ? String(row.value) : row.value_text, unit: row.unit_text, refLow: row.ref_low, refHigh: row.ref_high })
    : null;
  const slip = implausibleByRule(row);
  const implausible = slip || row.value_unreadable || row.range_reversed;
  const unit = unitFeature(row);
  const hold = row.held ? 'row_context' as const : row.range_continues ? 'range_second_line' as const : row.range_scale_mismatch ? 'range_scale' as const : holdReason({ marker_code: code, unit_recognised: unit === 'recognised', value_text: row.value_text, label: row.raw_name, unit_text: row.unit_text, ref_high: row.ref_high, match: row.match }) ?? (onStrictLimit(row) ? 'on_strict_limit' as const : null) ?? (rangeInWords(row) ? 'range_in_words' as const : null) ?? (rangeWithUnit(row) ? 'range_with_unit' as const : null) ?? rangeHold(code, norm?.value_normalised, norm?.unit_normalised) ?? printedRangeHold(code, norm?.ref_low_normalised, norm?.ref_high_normalised);
  const reviewReason: ExtractedValue['review_reason'] = row.value_unreadable ? 'value_unreadable' : row.range_reversed ? 'range_reversed' : slip ? 'unit_plausibility' : row.qualifier !== null ? 'qualifier' : null;
  const dict: ConfidenceFeatures['dict'] = code === null ? (row.match.suggestion !== null ? 'fuzzy' : 'none')
    : row.match.reason === 'printed_name' ? (row.match.misspelling ? 'misspelling' : 'exact') : 'context';
  const confidence = confidenceOf({
    source, ocr: 1, dict, unit, range: row.ref_low !== null || row.ref_high !== null ? 'parsed' : row.ref_range_text !== null ? 'unparsed' : 'none',
    flag: flagFeature(row), plausibility: implausible ? 'implausible' : 'ok',
  });
  const routed = routeValue({ origin: 'parser', source, confidence, marker_code: code, unit_recognised: unit === 'recognised', plausible: !implausible, hold }, thresholds);
  // a "<0.5" or ">2000" result is a bound, not a measurement: it is never charted without a person looking at it
  const accepted = routed.verification_status === 'auto_accepted' && row.qualifier === null;
  return {
    raw_text: row.raw_text, raw_name: row.raw_name, marker_code: code, value_original: row.value_text, value: row.value, qualifier: row.qualifier,
    unit_original: row.unit_text, value_normalised: row.qualifier === null && !slip ? norm?.value_normalised ?? null : null, unit_normalised: row.qualifier === null && !slip ? norm?.unit_normalised ?? null : null,
    ref_range_text: row.ref_range_text, ref_low: row.ref_low, ref_high: row.ref_high, flag: row.flag_printed, confidence, page: row.page, bbox: row.bbox, value_bbox: row.value_bbox, panel: row.panel, printed_sample: sampleOfRow(row.cues),
    review_reason: reviewReason, hold, ...(accepted ? {} : { doubts: hiddenDoubts(row, norm, unit) }), source, origin: 'parser', verification_status: accepted ? 'auto_accepted' : 'pending', chart_eligible: accepted, review: !accepted, loinc: norm?.loinc ?? (code ? entryOf(code)?.loinc[0]?.code ?? null : null),
  };
}

/** Reads one page after another: a panel and the report's names carry over, and a page that cannot be read is listed, never thrown. */
function reader(opts: ExtractOptions) {
  const thresholds = opts.thresholds ?? shippedThresholds;
  // no source named, or one that is not a known source: the strictest, which is never auto-accepted. A caller that read a born-digital text layer says so with source: 'digital'.
  const source: Source = opts.source === 'digital' || opts.source === 'embedded-ocr' || opts.source === 'ocr' ? opts.source : 'ocr';
  const values: ExtractedValue[] = []; const unreadable: number[] = []; const sources: Source[] = [];
  let state = emptyState();
  // the results at the foot of the page before whose range may go on, with where their value is in the list
  let foot: (OpenRange & { at: number; source: Source })[] = [];
  const page = (page: PositionedText, index: number): void => {
    for (const o of foot) if (rangeRunsOnTop(page, o)) values[o.at] = valueOf(cutAtPageBreak(o), o.source, thresholds);
    foot = [];
    const read = readPage(page, state, opts.knownContext ?? null);
    if (!read) { sources.push(source === 'digital' ? 'embedded-ocr' : source); unreadable.push(page && typeof page === 'object' && Number.isFinite((page as PositionedText).page) ? (page as PositionedText).page : index + 1); return; }
    state = read.state;
    // a digital claim is made stricter per page (text-source.ts): page pictures, invisible text, a scanner in the metadata, or a row lying on a picture mean an OCR layer, for every row of the page
    let src = pageSource(source, page, opts.metadata);
    if (src === 'digital' && (tooMuchToLayOver(page, read.rows.length) || read.rows.some((row) => onPicture(page, row.bbox) || onPicture(page, row.value_bbox)))) src = 'embedded-ocr';
    sources.push(src);
    for (const row of read.rows) {
      const open = read.open.find((o) => o.row === row);
      if (open) foot.push({ ...open, at: values.length, source: src });
      values.push(valueOf(row, src, thresholds));
    }
  };
  return { page, result: { values, unreadable }, sources };
}

/** Values of every readable page, in reading order, and the numbers of the pages that could not be read. */
export function parseDocument(pages: readonly PositionedText[], opts: ExtractOptions = {}): { values: ExtractedValue[]; unreadable: number[] } {
  const r = reader(opts);
  (Array.isArray(pages) ? pages : []).forEach(r.page);
  return r.result;
}

/** The same, handing the event loop back between pages so the screen stays alive (S5-A12: the upload reads on the device). */
export async function parseDocumentYielding(pages: readonly PositionedText[], opts: ExtractOptions = {}): Promise<{ values: ExtractedValue[]; unreadable: number[]; /** How each page was read, in page order. */ sources: Source[] }> {
  const r = reader(opts);
  for (const [i, p] of (Array.isArray(pages) ? pages : []).entries()) { r.page(p, i); await new Promise<void>((done) => setTimeout(done, 0)); }
  return { ...r.result, sources: r.sources };
}

export function extractValues(pages: readonly PositionedText[], opts: ExtractOptions = {}): ExtractedValue[] {
  return parseDocument(pages, opts).values;
}
