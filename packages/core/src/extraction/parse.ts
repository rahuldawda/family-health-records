// S5-A2 (STORY-012, STORY-015, STORY-016, STORY-018): the rows of one text-layer page, as printed. Pure: no I/O, no logging, nothing read from outside the page it is given.
// A row is kept only with a dictionary marker, or with a recognised unit and a printed range (DOCUMENT_PIPELINE 6.6). Nothing is guessed: a range that is not printed stays null,
// "Nil" is text and never 0, and a name the dictionary does not print is kept with marker_code null. Contract: docs/testing/s5/S5-A2.md.
import { WHEN, hasUnreadLetters, isColumnLine, isContactLine, isCoverNotice, isExplainedHeading, isExplanation, isIgnoredPhrase, isKnownHeading, isKnownSampleLine, isLabelledMethod, isLaboratoryName, isMethodLine, isOrdinaryLine, isOrganisationLine, isPatientLine, isPlaceName, isPlainTestName, isReportTitle, isRunningText, isSignature, labelsSample, listsItsTests, speaksOfOtherResults, namesAnotherMaterial, namesAnotherSample, namesTests, saysBloodSample, testHeading } from './known-context.ts';
import { isPanelHeading, matchMarker, namesOfTest, withinOne, mayBePartOfName, nameKey, otherSpecimens } from './matching.ts';
import type { SampleCues } from './sample.ts';
import { dictEntries, entryOf, foldUnit, rangeKeepsItsUnit, rangeScaleMismatch } from './units.ts';
import possibleRanges from './possible-ranges.json' with { type: 'json' };

export interface TextItem { text: string; x: number; y: number; w: number; h: number }
/** Points, origin top-left, `y` the top of the item. */
/** An image painted on the page (points, origin top-left). Optional: the adapter reports it so that an OCR layer over a scanned page is told apart from born-digital text (text-source.ts). */
export interface PageImage { x: number; y: number; w: number; h: number; /** STORY-124 (pdf/graphics.ts): the very same picture lies at this place, under the text, on this many pages; `samePicture` tells it from the others. Absent for one page only. */ onPages?: number; samePicture?: string }
export interface PositionedText { page: number; width: number; height: number; items: TextItem[]; images?: PageImage[]; /** Text on the page is drawn in an invisible render mode, as an OCR layer is (pdf/graphics.ts `pageImages`). */ invisibleText?: boolean }
export type Box = [number, number, number, number];
export interface ParsedRow {
  raw_text: string; raw_name: string; marker_code: string | null;
  value_text: string; value: number | null; qualifier: '<' | '>' | '<=' | '>=' | null;
  unit_text: string | null; ref_range_text: string | null; ref_low: number | null; ref_high: number | null;
  flag_printed: 'H' | 'L' | null; page: number; bbox: Box; value_bbox: Box; panel: string | null; /** STORY-125: what stands around the row about its sample (sample.ts). */ cues: SampleCues;
  /** a value was printed but could not be read as a number (a decimal comma, a typo): value_text holds what was printed, value is null, and the row is for review */
  value_unreadable: boolean;
  /** the printed range has its bounds the wrong way round (17.0 - 13.0): kept as printed text, no bounds, and the row is for review */
  range_reversed: boolean;
  /** the printed range is in another scale than the value: its bounds are dropped and a person looks */
  range_scale_mismatch?: boolean;
  /** STORY-124: the laboratory printed a mark beside the value (H, L, *, an arrow) */
  marked?: boolean;
  /** the range column goes on to a second line (a list of bands): no bound is read, and the row waits */
  range_continues?: boolean;
  /** how the name matched (matching.ts `reason` and whether the printed name is a listed misspelling): used by the confidence score */
  match: { reason: string; review: boolean; misspelling: boolean; suggestion: string | null; /** STORY-124: the names of the test the label was put together of */ names?: readonly string[] };
  /** something around the row says a person must look: a line that may be part of its name, or a "previous" or "control" heading */
  held: boolean;
  /** STORY-124: `held`, and the only thing around the row is a short heading above it on this page that the app does not know and that says nothing of another day, person, sample or a control */
  heading_unknown?: true;
  /** STORY-127: that heading as printed; several, from the top, when more than one stands above the row. The person who checks the row sees it. */
  unknown_heading?: string;
  /** STORY-124: the page (its own patient and blood sample above its table) or the row's own heading says which sample it is, and nothing on the page names another: pages of another sample in the same file do not hold it. */
  own_context?: 'page' | 'heading';
}
/** What one page hands to the next: the document title, the panel a table continues under, and the names of the rows seen so far (the report's other names). */
export interface PageState { title: string | null; panel: string | null; reportNames: string[]; /** The last line that named another specimen; only a sample line naming blood ends it, never a heading, unless the heading names the blood sample of its own test (STORY-124). */ sample: string | null; /** Under a "previous" or "control" heading. */ held: boolean; /** A page with no result row carried a line that is not known (the apps' read). */ unknown: boolean;
  /** STORY-124: an earlier page ended in a line that is not known, and nothing in it dates, repeats or names a person or a control. It holds what follows, but for the rows under a heading of their own test and blood sample. */ loose?: boolean;
  /** STORY-124: the same, for words that say more. It ends at a page that prints its own patient and blood sample above its table; words of old results and controls (`held`) do not. */ tail?: boolean }
export const emptyState = (): PageState => ({ title: null, panel: null, reportNames: [], sample: null, held: false, unknown: false });

// ---------- shapes (formatting only: no medical value is written here)
// digit grouping: Western (120,000) or Indian lakh and crore (1,20,000, 12,34,567); the first group never starts with 0 (so "0,200" is a decimal comma, not 200), and a comma anywhere
// else (5,5, 1,23) is not a number here: the row is surfaced for review with what was printed, never read as a guessed value
const NUM = String.raw`(?:[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?|[1-9]\d?(?:,\d{2})+,\d{3}(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)`;
/** a token that has a comma between digits but is not valid grouping: a decimal comma or a typo, to be shown for review, not read */
const RE_BAD_COMMA = /^(?:<=|>=|<|>|\u2264|\u2265)?\d[\d,.]*,\d[\d,.]*$/;
const RE_QUALIFIER_TOKEN = /^(?:<=|>=|<|>|\u2264|\u2265)$/;
const RE_NUM = new RegExp(`^${NUM}$`);
const RE_QUALIFIED = new RegExp(`^(<=|>=|<|>|\u2264|\u2265)\\s?(${NUM})$`);
const RE_TEXT_RANGE = new RegExp(`^\\d+(?:\\.\\d+)?\\s?-\\s?\\d+(?:\\.\\d+)?$`);
/** A range between two numbers or behind a sign, then nothing or a space and the row's own unit. */
const RE_RANGE_BETWEEN = new RegExp(`^(${NUM})\\s*(?:-|\u2013|\u2014|to)\\s*(${NUM})(?: (\\S.*))?$`, 'i');
const RE_RANGE_ONE_SIDED = new RegExp(`^(<=|>=|<|>|\u2264|\u2265)\\s*(${NUM})(?: (\\S.*))?$`);
/** The whole printed range in words (clinical ruling, 23 Dec 2026): a plain number, then nothing or the row's own unit. As with the signs, a bound does not record whether it includes its number. */
const RE_RANGE_WORDS = /^(below|less than|up ?to|above|more than) (\d+(?:\.\d+)?)(?: (\S.*))?$/i;
const RE_UNIT_SHAPE = /^[\w.\u00b5\u03bc%*^]*\/[\w.\u00b5\u03bc^*]+$|^%$/;
const RE_FLAG = /^(?:H|L|HH|LL|High|Low|HIGH|LOW|\(H\)|\(L\)|\*|\u2191|\u2193)$/;
/** A year, 1900 to 2099, by itself or in a date. */
const RE_YEAR = /(?<!\d)(?:19|20)\d\d(?!\d)/;
const RE_PAGE_FOOTER = /\bpage\s+\d+\s*(?:of|\/)\s*\d+\b/i;
const HEADER_TEST = /^(?:test|tests|test name|investigation|parameter)$/i;
const HEADER_RESULT = /^(?:result|results|value|observed value)$/i;
const RE_REF_LABEL = /^ref(?:erence)?\.?:?$/i;
/** A heading nobody listed is told from a person's bare name only by a word that sections have and people do not. Without one the line stays a full doubt. */
const RE_SECTION_WORD = /\b(?:profile|panel|tests?|screen|screening|markers?|stud(?:y|ies)|assays?|examination|analysis|levels?|function|count|investigations?|biochemistry|chemistry|ha?ematology|serology|immunology|pathology|microbiology|endocrinology)\b/i;
/** "Duplicate copy of old report", "<a name> (Son)". */
const RE_NOT_THESE = /\b(?:duplicate|old) (?:copy|report)\b|\((?:son|daughter|wife|husband|spouse|partner|mother|father|brother|sister|child|baby|relative)\)/i;
/** These say that more than one day, or not the report's own results, may stand below. */
const RE_COMPARES = /\b(?:trends?|trending|compar\w*|histor\w*|serial|cumulative|progress\w*|monitoring|summary|graphs?|charts?|over time|by (?:year|month|date)|former|past|before|after|then|since|recent|outside|family|relative|parent|child|baby|spouse|partner)\b/i;
/** A name that ends here goes on somewhere else. */
const RE_HALF_NAME = /[,/&(\u2013-]\s*$/;
const RE_SAMPLE_LINE = /^(?:sample|specimen)(?:\s+type)?\s*[:-]?(?:\s|$)/i;
const RE_PREVIOUS_OR_CONTROL = /\b(?:previous|(?<!\b(?:good|fair|poor|excellent|glyca?emic) )control|last visit|(?:last|past|prior|earlier) results?)\b/i;
/** Old, historical or QC results said in any line, however long (security N3). "previous reports" alone is a footer's advice and is not one of them. */
const RE_OLD_RESULTS = /\b(?:(?:previous|old|past|prior|earlier) (?:results?|values?|data)|result history|historical|results? dated|internal qc|trends? (?:analysis|report|chart|graph)|cumulative (?:report|results?))\b/i;
/** A short line that opens an explanation: a row below it on the same page may be an example or a limit, not a result (in v1 a wrong row cannot be removed from a chart, so it waits). */
const RE_EXPLAINING = /^(?:interpretation|interpretive|interpretative|guidelines?)\b/i;
/** Words that introduce a specimen in any wording (security N1): a line naming another specimen with one of them also holds what follows on later pages. */
const RE_SPECIMEN_WORD = /\b(?:sample|specimen|material)\b/i;
/** A sample label anywhere in a line, however long: "..., Sample Type: Urine, ...". */
/** The name of a urine examination, made of these words only. */
const URINE_WORDS = new Set('urine routine microscopy microscopic examination analysis urinalysis complete extended physical chemical test profile and'.split(' '));
const isUrineHeading = (text: string): boolean => nameKey(text).split(' ').every((w) => URINE_WORDS.has(w)) && /\burin/i.test(text) && /\b(?:examination|routine|microscop\w+|analysis|urinalysis)\b/i.test(text);
/** "Sample Type : Urine", alone in its cell: a timed or a mixed sample ("24 Hour Urine", "Urine & Serum") is another one. */
const RE_URINE_SAMPLE = /\b(?:sample|specimen)\s+type\s*[:-]\s*(?:spot |random )?urine(?=\s*$|\s+report\s+status\b)/i;
const RE_SAMPLE_LABEL = /\b(?:sample|specimen)(?:\s+type)?\s*[:-]/i;
/** What a sample line says when the sample is blood; only this ends another specimen. */
const RE_BLOOD = /\b(?:blood|serum|plasma|edta|fluoride)\b/i;

// graded results as the dictionary lists them, plus the two the dictionary's range note names as text values
const ORDINALS = new Set<string>();
for (const e of dictEntries) for (const v of ((e as unknown as { ordinal_values?: string[] }).ordinal_values ?? [])) ORDINALS.add(v.toLowerCase());
for (const w of ['occasional', 'few']) ORDINALS.add(w);
const isOrdinal = (t: string): boolean => ORDINALS.has(t.toLowerCase()) || /^\d\+$/.test(t) || /^\+{1,4}$/.test(t);
const KNOWN_UNITS = new Set<string>();
for (const e of dictEntries) for (const u of e.accepted_units) if (u.unit !== '') KNOWN_UNITS.add(foldUnit(u.unit));
/** The unit of a filtration rate has two slashes, which no other unit has; without it the row would be no row, and would hold the ones under it. */
const RE_RATE_UNIT = /^ml\/min\/1\.73\s?m(?:2|\^2|\u00b2)$/i;
const isUnitSpan = (s: string): boolean => KNOWN_UNITS.has(foldUnit(s)) || RE_RATE_UNIT.test(s) || (!/\s/.test(s) && RE_UNIT_SHAPE.test(s));
const KNOWN_PANELS = new Set<string>();
for (const e of dictEntries) for (const pn of ((e as unknown as { panels?: string[] }).panels ?? [])) KNOWN_PANELS.add(nameKey(pn));
/** The whole line is a panel the dictionary lists. */
export const isListedPanel = (text: string): boolean => KNOWN_PANELS.has(nameKey(text));
const num = (s: string): number => Number(s.replace(/,/g, ''));
/** A number printed with commas, without them, when the grouping is one the parser reads (NUM above); any other text as it is ("1,5" stays, and is no number). */
export const ungrouped = (s: string): string => (s.includes(',') && RE_NUM.test(s) ? s.replace(/,/g, '') : s);

type ValueKind = 'number' | 'ordinal' | 'textrange';
function valueKind(t: string): ValueKind | null {
  if (RE_NUM.test(t) || RE_QUALIFIED.test(t)) return 'number';
  if (isOrdinal(t)) return 'ordinal';
  if (RE_TEXT_RANGE.test(t)) return 'textrange';
  return null;
}
/** A result the parser reads as words and never as a number: a graded word ("Nil", "Trace", "2+") or a range of counts ("2-4"). */
export const isTextResult = (t: string): boolean => { const k = valueKind(t); return k === 'ordinal' || k === 'textrange'; };

// ---------- tokens
interface Tok { text: string; item: number; start: number; end: number }
function tokenize(items: TextItem[]): Tok[] {
  const out: Tok[] = [];
  items.forEach((it, item) => { for (const m of it.text.matchAll(/\S+/g)) out.push({ text: m[0], item, start: m.index!, end: m.index! + m[0].length }); });
  return out;
}
/** The printed text of tokens a..b-1 (b exclusive), with the item's own spacing inside an item and one space between items. */
function spanText(items: TextItem[], toks: Tok[], a: number, b: number): string {
  const parts: string[] = [];
  let i = a;
  while (i < b) {
    let j = i;
    while (j + 1 < b && toks[j + 1]!.item === toks[i]!.item) j++;
    parts.push(items[toks[i]!.item]!.text.slice(toks[i]!.start, toks[j]!.end));
    i = j + 1;
  }
  return parts.join(' ');
}
interface Rect { x: number; y: number; w: number; h: number }
function spanRects(items: TextItem[], toks: Tok[], a: number, b: number): Rect[] {
  const rects: Rect[] = [];
  let i = a;
  while (i < b) {
    let j = i;
    while (j + 1 < b && toks[j + 1]!.item === toks[i]!.item) j++;
    const it = items[toks[i]!.item]!; const len = Math.max(1, it.text.length);
    const s = toks[i]!.start; const e = toks[j]!.end;
    rects.push({ x: it.x + (it.w * s) / len, y: it.y, w: (it.w * (e - s)) / len, h: it.h });
    i = j + 1;
  }
  return rects;
}
function toBox(rects: Rect[], page: PositionedText): Box {
  const w = page.width > 0 ? page.width : 1; const h = page.height > 0 ? page.height : 1;
  const x0 = Math.min(...rects.map((r) => r.x)); const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w)); const y1 = Math.max(...rects.map((r) => r.y + (r.h > 0 ? r.h : 1)));
  const cx0 = Math.min(1, Math.max(0, x0 / w)); const cy0 = Math.min(1, Math.max(0, y0 / h));
  const cx1 = Math.min(1, Math.max(cx0, x1 / w)); const cy1 = Math.min(1, Math.max(cy0, y1 / h));
  return [cx0, cy0, cx1 - cx0, cy1 - cy0];
}

// ---------- one row from the items of one table line (or one dashboard card), left to right
interface Structure {
  name: string; value_text: string; value: number | null; qualifier: ParsedRow['qualifier'];
  unit_text: string | null; ref_range_text: string | null; ref_low: number | null; ref_high: number | null;
  flag: 'H' | 'L' | '*' | null; items: TextItem[]; valueRects: Rect[]; rects: Rect[]; unreadable: boolean; reversed: boolean;
  /** where the printed range starts, when there is one */
  rangeX: number | null;
}
interface Tail { flag: string | null; unit: [number, number] | null; range: { a: number; b: number; text: string; low: number | null; high: number | null; reversed?: boolean } | null }

export function parseRange(text: string, unitText: string | null): { low: number | null; high: number | null; reversed?: boolean } | null {
  const t = text.trim();
  // a unit at the end of a range must be the value's own, or the range is not read
  const own = (unit: string | undefined): boolean => unit === undefined || (unitText !== null && foldUnit(unit) === foldUnit(unitText));
  let m = RE_RANGE_BETWEEN.exec(t);
  if (m && own(m[3])) {
    const lo = num(m[1]!); const hi = num(m[2]!);
    if (lo <= hi) return { low: lo, high: hi };
    // a reversed range is kept as printed, with no bounds, and shown for review; one with a unit stays unread, so its printed words are not dropped
    if (m[3] === undefined) return { low: null, high: null, reversed: true };
  }
  m = RE_RANGE_ONE_SIDED.exec(t);
  if (m && own(m[3])) return m[1] === '<' || m[1] === '<=' || m[1] === '\u2264' ? { low: null, high: num(m[2]!) } : { low: num(m[2]!), high: null };
  const w = RE_RANGE_WORDS.exec(t);
  if (w && own(w[3])) return /^(?:above|more than)$/i.test(w[1]!) ? { low: num(w[2]!), high: null } : { low: null, high: num(w[2]!) };
  if (isOrdinal(t)) return { low: null, high: null };
  return null;
}

/** [flag] [unit] [flag] [range] [flag]: everything after the value, all of it consumed, at most one flag. */
function parseTail(items: TextItem[], toks: Tok[], from: number): Tail | null {
  const n = toks.length;
  let k = from;
  const hold: { flag: string | null } = { flag: null };
  const takeFlag = (): void => { if (hold.flag === null && k < n && RE_FLAG.test(toks[k]!.text)) { hold.flag = toks[k]!.text; k++; } };
  takeFlag();
  let unit: [number, number] | null = null;
  for (const len of [3, 2, 1]) {
    if (k + len <= n && isUnitSpan(spanText(items, toks, k, k + len))) { unit = [k, k + len]; k += len; break; }
  }
  takeFlag();
  let end = n;
  if (hold.flag === null && end > k && RE_FLAG.test(toks[end - 1]!.text)) { hold.flag = toks[end - 1]!.text; end--; }
  if (k >= end) return { flag: hold.flag, unit, range: null };
  const text = spanText(items, toks, k, end);
  const parsed = parseRange(text, unit ? spanText(items, toks, unit[0], unit[1]) : null);
  if (parsed) return { flag: hold.flag, unit, range: { a: k, b: end, text, ...parsed } };
  // a printed range that is words ("Desirable: <200 Borderline: 200-239"): kept as text when it is whole cells, its bounds stay null
  if (toks[k]!.start === 0 && end - k <= 14 && (end >= n || toks[end]!.item !== toks[end - 1]!.item)) return { flag: hold.flag, unit, range: { a: k, b: end, text, low: null, high: null } };
  return null;
}

const flagOf = (t: string | null): 'H' | 'L' | '*' | null => (t === null ? null : t === '*' ? '*' : /^(?:H|HH|High|HIGH|\(H\)|\u2191)$/.test(t) ? 'H' : 'L');

const rangeStart = (items: TextItem[], toks: Tok[], tail: Tail): number | null => (tail.range ? spanRects(items, toks, tail.range.a, tail.range.b)[0]!.x : null);

function structureOf(items: TextItem[]): Structure | null {
  const toks = tokenize(items);
  if (toks.length < 2) return null;
  const single = items.length === 1;
  const atItemStart = (t: Tok): boolean => single || (t.start === 0 && t.item !== 0);
  for (let i = 1; i < toks.length; i++) {
    const t = toks[i]!;
    if (!atItemStart(t)) continue;
    if (toks.slice(1, i).some((x) => RE_BAD_COMMA.test(x.text))) continue; // an unreadable number sits in the name part: this is not a result row, the second pass shows it for review
    // a spaced qualifier ("< 0.5", ">= 13.5") is a qualifier on the number after it, as "<0.5" is; it needs a unit after it, or "Total Cholesterol < 200" (a range) would read as a result
    const spaced = RE_QUALIFIER_TOKEN.test(t.text) && i + 1 < toks.length && RE_NUM.test(toks[i + 1]!.text);
    const kind = spaced ? 'number' : valueKind(t.text);
    if (kind === null) continue;
    const name = spanText(items, toks, 0, i);
    if (name === '' || name.endsWith(':') || !/[A-Za-z\u00c0-\uffff]/.test(name) || name.length > 90) continue;
    const tail = parseTail(items, toks, spaced ? i + 2 : i + 1);
    if (!tail || (spaced && tail.unit === null)) continue;
    let value: number | null = null; let qualifier: Structure['qualifier'] = null; let valueText = t.text;
    if (spaced) {
      qualifier = (t.text === '\u2264' ? '<=' : t.text === '\u2265' ? '>=' : t.text) as Structure['qualifier']; value = num(toks[i + 1]!.text); valueText = spanText(items, toks, i, i + 2);
    } else if (kind === 'number') {
      const q = RE_QUALIFIED.exec(t.text);
      if (q) { qualifier = (q[1] === '\u2264' ? '<=' : q[1] === '\u2265' ? '>=' : q[1]) as Structure['qualifier']; value = num(q[2]!); } else value = num(t.text);
    }
    return {
      name, value_text: valueText, value, qualifier, unit_text: tail.unit ? spanText(items, toks, tail.unit[0], tail.unit[1]) : null,
      ref_range_text: tail.range ? tail.range.text : null, ref_low: tail.range ? tail.range.low : null, ref_high: tail.range ? tail.range.high : null, reversed: !!tail.range?.reversed,
      flag: flagOf(tail.flag), items, rangeX: rangeStart(items, toks, tail), valueRects: spanRects(items, toks, i, spaced ? i + 2 : i + 1), rects: items.map((it) => ({ x: it.x, y: it.y, w: it.w, h: it.h })), unreadable: false,
    };
  }
  // a printed result that is not a number ("5,5", "0,200"): kept as a row of what was printed, for review, so the person can see a value is there
  for (let i = 1; i < toks.length; i++) {
    const t = toks[i]!;
    if (!atItemStart(t) || !RE_BAD_COMMA.test(t.text)) continue;
    const name = spanText(items, toks, 0, i);
    if (name === '' || name.endsWith(':') || !/[A-Za-z\u00c0-\uffff]/.test(name) || name.length > 90) continue;
    const tail = parseTail(items, toks, i + 1);
    if (!tail) continue;
    return {
      name, value_text: t.text, value: null, qualifier: null, unit_text: tail.unit ? spanText(items, toks, tail.unit[0], tail.unit[1]) : null,
      ref_range_text: tail.range ? tail.range.text : null, ref_low: tail.range ? tail.range.low : null, ref_high: tail.range ? tail.range.high : null, reversed: !!tail.range?.reversed,
      flag: flagOf(tail.flag), items, rangeX: rangeStart(items, toks, tail), valueRects: spanRects(items, toks, i, i + 1), rects: items.map((it) => ({ x: it.x, y: it.y, w: it.w, h: it.h })), unreadable: true,
    };
  }
  return null;
}

// ---------- STORY-124: a row read by the columns its table prints
const HEADER_UNIT = /^units?$/i;
const HEADER_RANGE = /\b(?:ref|reference|range|interval)\b/i;
function columnsOf(line: Line): Columns | null {
  const at = (re: RegExp): TextItem[] => line.items.filter((i) => re.test(i.text));
  const [name] = at(HEADER_TEST), [value, second] = at(HEADER_RESULT);
  if (!name || !value || second || at(HEADER_TEST).length > 1 || value.x <= name.x) return null;
  const unit = at(HEADER_UNIT)[0]?.x ?? null, range = line.items.find((i) => i.x > value.x && HEADER_RANGE.test(i.text))?.x ?? null;
  return { name: name.x, value: value.x, unit, range };
}
/** The lines of a table, its headings and methods stand closer than this, in points. */
const TABLE_GAP = 45;
/** Cells start this close to the head of their column. */
const COLUMN_SLACK = 12;
/** A row whose value is words ("Non Reactive", "Pale Yellow"), or whose unit or range no form here knows ("mm/1st hour"), read by where its cells stand under the head of the table. What is printed is kept as it is. */
function rowByColumns(items: TextItem[], c: Columns): Structure | null {
  const edge = (x: number | null): number => (x === null ? Infinity : x - COLUMN_SLACK);
  const part = (from: number, to: number): TextItem[] => items.filter((i) => i.x >= from && i.x < to);
  const names = part(-Infinity, edge(c.value)), values = part(edge(c.value), Math.min(edge(c.unit), edge(c.range)));
  const units = c.unit === null ? [] : part(edge(c.unit), edge(c.range)), ranges = c.range === null ? [] : part(edge(c.range), Infinity);
  const name = textOf(names), said = textOf(values), unit = textOf(units), range = textOf(ranges);
  if (names.length === 0 || values.length === 0 || Math.abs(names[0]!.x - c.name) > 25 || !/\p{L}/u.test(name) || name.length > 90 || /[:=]$/.test(name) || said.length > 24 || said.split(/\s+/).length > 3 || isExplainedHeading(said) || !/^[\p{L}\p{N}<>\u2264\u2265+]/u.test(said) || /[:=]/.test(said) || unit.length > 30 || range.length > 200) return null;
  const q = RE_QUALIFIED.exec(said);
  const number = RE_NUM.test(said) ? num(said) : q ? num(q[2]!) : null;
  const sign = q ? (q[1] === '\u2264' ? '<=' : q[1] === '\u2265' ? '>=' : q[1]) as Structure['qualifier'] : null;
  const limits = range === '' ? null : parseRange(range, unit === '' ? null : unit);
  return { name, value_text: said, value: number, qualifier: sign, unit_text: unit === '' ? null : unit, ref_range_text: range === '' ? null : range, ref_low: limits?.low ?? null, ref_high: limits?.high ?? null, reversed: limits?.reversed === true, flag: null,
    items, rangeX: ranges[0]?.x ?? null, valueRects: values.map((v) => ({ x: v.x, y: v.y, w: v.w, h: v.h })), rects: items.map((i) => ({ x: i.x, y: i.y, w: i.w, h: i.h })), unreadable: false };
}

const POSSIBLE = possibleRanges.ranges as unknown as Record<string, { low: number; high: number } | undefined>;

// ---------- the page
interface Line { y: number; items: TextItem[]; virtual: boolean; /** A card with a line that is neither its name, value nor unit. */ odd?: boolean }
interface HeaderLine { y: number; starts: number[]; /** STORY-124: where the columns of a table of one block start. */ cols: Columns | null }
interface Columns { name: number; value: number; unit: number | null; range: number | null }

const bottom = (i: TextItem): number => i.y + i.h;
function groupLines(items: TextItem[]): Line[] {
  const sorted = [...items].sort((a, b) => bottom(a) - bottom(b) || a.x - b.x);
  const lines: Line[] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(bottom(it) - last.y) <= 2.5) last.items.push(it); else lines.push({ y: bottom(it), items: [it], virtual: false });
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x);
  return lines;
}

/** How far above its "Ref:" line a card reaches, in points: its name is the topmost item in that reach (a page heading above it is not part of the card). */
const CARD_REACH = 70;

/** Dashboard cards: a name, a big value, an optional flag, a unit and "Ref: range" in one column, one card per "Ref:" label. */
function cardLines(items: TextItem[]): { lines: Line[]; used: Set<TextItem> } {
  const refs = items.filter((i) => RE_REF_LABEL.test(i.text.trim()));
  const used = new Set<TextItem>(); const lines: Line[] = [];
  if (refs.length < 2) return { lines, used };
  const cols = [...new Set(refs.map((r) => Math.round(r.x / 4)))].map((c) => c * 4).sort((a, b) => a - b);
  const colOf = (x: number): number => { let c = 0; cols.forEach((s, k) => { if (x >= s - 6) c = k; }); return c; };
  const byCol = new Map<number, TextItem[]>();
  for (const r of refs) (byCol.get(colOf(r.x)) ?? byCol.set(colOf(r.x), []).get(colOf(r.x))!).push(r);
  for (const [col, list] of byCol) {
    list.sort((a, b) => a.y - b.y);
    const x0 = cols[col]! - 6; const x1 = col + 1 < cols.length ? cols[col + 1]! - 6 : Infinity;
    let prev = -Infinity;
    for (const ref of list) {
      const inCard = items.filter((i) => !used.has(i) && i !== ref && i.x >= x0 && i.x < x1 && bottom(i) > prev + 2 && bottom(i) <= bottom(ref) - 2 && bottom(ref) - bottom(i) <= CARD_REACH);
      const sameRow = items.filter((i) => !used.has(i) && i !== ref && i.x > ref.x && i.x < x1 && Math.abs(bottom(i) - bottom(ref)) <= 2.5);
      prev = bottom(ref);
      if (inCard.length < 2) continue;
      inCard.sort((a, b) => a.y - b.y || a.x - b.x);
      const name = inCard[0]!;
      const flag = inCard.find((i) => i !== name && RE_FLAG.test(i.text.trim()));
      const rest = inCard.filter((i) => i !== name && i !== flag);
      if (rest.length < 1) continue;
      const value = [...rest].sort((a, b) => b.h - a.h || a.y - b.y)[0]!;
      const unit = rest.filter((i) => i !== value);
      const ordered = [name, value, ...(flag ? [flag] : []), ...unit.sort((a, b) => a.y - b.y), ...sameRow.sort((a, b) => a.x - b.x)];
      for (const i of [...inCard, ref, ...sameRow]) used.add(i);
      lines.push({ y: name.y + name.h, items: ordered, virtual: true, odd: unit.some((i) => !isUnitSpan(i.text.trim())) });
    }
  }
  return { lines, used };
}

function valid(p: unknown): p is PositionedText {
  if (typeof p !== 'object' || p === null) return false;
  const t = p as PositionedText;
  if (!Array.isArray(t.items) || !Number.isFinite(t.width) || !Number.isFinite(t.height) || !Number.isFinite(t.page)) return false;
  return t.items.every((i) => typeof i === 'object' && i !== null && typeof i.text === 'string' && [i.x, i.y, i.w, i.h].every((n) => typeof n === 'number' && Number.isFinite(n)));
}

/** STORY-124: a heading of one test, or of a panel, with the blood sample it was measured in ("Creatinine - Serum"), confirmed by the first row under it. */
interface TestHead { y: number; text: string; sample: string }
interface RawRow { cues: Omit<SampleCues, 'name'>; /** The confirmed heading the row stands under. */ head: TestHead | null; /** It stands under the heading of a test with any sample: a result, whatever it is called. */ titled: boolean; s: Structure; section: string; panel: string | null; lastY: number; seg: number; headings: string[]; held: boolean; /** Where the headings above it stand that are only not known. */ unheard?: number[]; unheardText?: string[]; virtual: boolean; /** It stands in the columns of a table under the patient's own block: a result, whatever it is called. */ listed: boolean; rangeContinues?: boolean; /** STORY-124: the range column shows that its range is whole on its own line. */ ranged?: boolean; /** The rest of its name, from the line under it. */ wrap?: string }
/** A single line that belongs to no row and was not used as anything else yet. */
interface Orphan { text: string; x: number; y: number }

/** A line about one line above or below the row, in its name column, that may be the rest of its name (security H-B): 'split' when it shares a word with a test name, 'beside' otherwise.
 *  A known panel heading with a clear gap is only a heading. */
function neighbour(r: RawRow, orphans: readonly Orphan[], headers: readonly HeaderLine[], rows: readonly RawRow[], free: (r: RawRow, y: number) => boolean): 'split' | 'beside' | null {
  if (r.virtual) return null;
  const name = r.s.items[0]!;
  const h = name.h > 0 ? name.h : 10;
  let found: 'beside' | null = null;
  for (const o of orphans) {
    if (free(r, o.y)) continue;
    const dy = Math.min(Math.abs(o.y - bottom(name)), Math.abs(o.y - r.lastY));
    // about three text heights: the halves of a name are not always set close (security re-review, H-B).
    // Inside the same table, above the name, a little more (N4, 3.4 heights); below it, or above the column header, that far is a section's heading.
    const sameTable = o.y < name.y && !headers.some((l) => l.y > o.y + 1 && l.y < name.y);
    // STORY-117: a half may also be indented as far as the name column goes, or stand any distance above with no other row between; there, only a known panel or title explains it
    const near = Math.abs(o.x - name.x) <= 25 && dy <= (sameTable ? 3.5 : 3) * h;
    if (!near) {
      const column = o.x >= name.x - 25 && o.x <= Math.max(name.x + 25, Math.min(...r.s.valueRects.map((v) => v.x)) - NAME_GAP);
      const alone = sameTable && !rows.some((x) => x !== r && x.seg === r.seg && x.lastY > o.y + 1 && x.lastY < bottom(name) - 1);
      if (!column || !(dy <= 3 * h || alone) || isExplainedHeading(o.text)) continue;
    }
    // a method line is no half of a name
    if (isMethodLine(o.text) || isLabelledMethod(o.text)) continue;
    // the part of a urine or stool report, never a half of a name either
    if (/^(?:physical|chemical|microscopic|macroscopic) examination$/i.test(o.text) || isUrineHeading(o.text)) continue;
    const heading = isPanelHeading(o.text);
    if (heading && dy >= 1.5 * h) continue;
    if (!heading && mayBePartOfName(o.text)) return 'split';
    found = 'beside';
  }
  return found;
}

/** A name that wraps onto the next line: "(2 hours after meal)" under "Glucose, Post Prandial"; or the rest of an open bracket (STORY-124). */
const isNameWrap = (i: TextItem, row: Structure): boolean => (/^[(a-z]/.test(i.text) || (/\([^()]*$/.test(row.name) && /^[^()]{1,40}\)$/.test(i.text))) && Math.abs(i.x - row.items[0]!.x) <= 3;

/** How far under a row the next line of its range column can be, in points (bottom to bottom). */
const RANGE_NEXT_LINE = 20;

// the plain cases of another band printed away from the range column: a word that names one, with a limit or an interval
const RE_BAND_WORD = /\b(?:female|male|pregnan(?:t|cy)|years|yrs|borderline|high|desirable)\b/i;
const RE_BAND_LIMIT = /(?:[<>\u2264\u2265]|\b(?:below|less than|up ?to|above|more than)\b) ?=? ?\d|\d ?(?:-|\u2013|to) ?\d|\d (?:and|or) (?:above|more|over|below|less)\b/i;
/** A band line: it names a band and a limit, and has no result of its own (no number before the range column, no test name the dictionary knows). */
function isBandLine(seg: TextItem[], rangeX: number): boolean {
  const text = seg.map((i) => i.text).join(' ');
  if (text.length > 120 || !RE_BAND_WORD.test(text) || !RE_BAND_LIMIT.test(text)) return false;
  if (seg.some((i) => i.x < rangeX - 3 && (RE_NUM.test(i.text) || RE_QUALIFIED.test(i.text)))) return false;
  const row = structureOf(seg);
  return row === null || matchMarker(row.name, { section: '', unit: row.unit_text, reportNames: [] }).marker_code === null;
}

// limits as a range prints them, and the words that name a band
const LIMIT = String.raw`(?:(?:<=?|>=?|\u2264|\u2265)|\b(?:below|less than|up ?to|above|over|more than)\b) ?=? ?\d+(?:[.,]\d+)*|\d+(?:[.,]\d+)* ?(?:(?:-|\u2013|\u2014|\bto\b) ?\d+(?:[.,]\d+)*|(?:and|or|&) (?:above|more|over|below|less|under)\b)`;
const RE_LIMIT = new RegExp(LIMIT, 'i');
const RE_LIMITS = new RegExp(LIMIT, 'gi');
const RE_DATE = /\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}/;
const BAND_WORDS = new Set(('male males female females men women adult adults child children boys girls newborn infant infants pregnant pregnancy trimester first second third 1st 2nd 3rd '
  + 'pre post non menopausal premenopausal postmenopausal follicular luteal ovulation phase desirable optimal near borderline high low very normal deficient deficiency insufficient insufficiency '
  + 'sufficient sufficiency toxicity diabetes diabetic prediabetes prediabetic impaired risk moderate elevated above below years yrs months age good fair poor control excellent').split(' '));
/** Nothing beside the limits but units, ages and band words. */
const onlyBandWords = (text: string): boolean => text.replace(RE_LIMITS, ' ').replace(/\b\d{1,3} ?(?=(?:years|yrs|months)\b)/gi, '').split(/[\s:;,()|=]+/)
  .every((t) => isUnitSpan(t) || t.toLowerCase().split('-').every((w) => w === '' || w === '&' || BAND_WORDS.has(w.replace(/\.$/, ''))));
const isBandShaped = (text: string): boolean => RE_LIMIT.test(text) && onlyBandWords(text);
/** STORY-117: as known context, a unit must be one the dictionary lists: "Old/Control" has the shape of a unit. */
const isKnownBand = (text: string): boolean => isBandShaped(text) && !WHEN.test(text) && !/(?<!\b(?:good|fair|poor|excellent) )\bcontrol\b/i.test(text) && text.split(/\s+/).every((t) => !/[a-z]{3,}\/[a-z]{3,}/i.test(t) || KNOWN_UNITS.has(foldUnit(t)));
/** STORY-117: words under a row that say nothing of whose, or of when, a result is. */
const isPlainNote = (text: string): boolean => !hasUnreadLetters(text) && !WHEN.test(text) && !/\b(?:results?|reports?|values?|controls?|qc|patient|sample)\b/i.test(text);
/** A band's name, with or without its limit: "Male:", "Adult female". */
const isBandLabel = (text: string): boolean => /[a-z]/i.test(text) && onlyBandWords(text);
/** A note under the test name ("Method: Direct", "(2 hours after meal)"). */
const RE_NAME_NOTE = /^(?:method\b|\()/i;
/** As long as a stored range can be (the database's check). */
const MAX_RANGE_TEXT = 200;
const textOf = (items: TextItem[]): string => items.map((i) => i.text).join(' ');
/** A column gap. Items closer than this are words of one cell. */
const CELL_GAP = 20;
const RE_UNFINISHED = /(?:[:=(\u2013\u2014-]|\b(?:sample|specimen|material|type|source|nature|by|at|of|no))\s*$/i;
/** The cells of a line: what a column gap or a "|" sets apart. */
function cellsOf(items: readonly TextItem[]): TextItem[][] {
  const runs: TextItem[][] = [];
  for (const i of [...items].sort((a, b) => a.x - b.x)) {
    const last = runs.at(-1)?.at(-1);
    if (last !== undefined && i.x - (last.x + last.w) < CELL_GAP) runs.at(-1)!.push(i);
    else runs.push([i]);
  }
  return runs.flatMap((run) => textOf(run).split('|').map((t) => t.trim()).filter((t) => t !== '').map((text) => [{ ...run[0]!, text }]));
}
const finishes = (i: TextItem): boolean => RE_FLAG.test(i.text) || isUnitSpan(i.text.replace(/^\(|\)$/g, ''));
/** The name column ends this far before the value column. */
const NAME_GAP = 40;

/** A line with a result of its own: a real name in the name column, and a result beside it. A word under the value alone ("CLIA", "Fasting") makes no result. */
function hasResult(seg: TextItem[], valueLeft: number, rangeX: number): boolean {
  const row = isBandLine(seg, rangeX) ? null : structureOf(seg);
  // "pH" is a unit too: what the dictionary lists as a test is a name
  const isName = (text: string): boolean => /[a-z]{2}/i.test(text) && (!onlyBandWords(text) || matchMarker(text, { section: '', unit: null, reportNames: [] }).marker_code !== null);
  if (row && isName(row.name) && row.valueRects.some((r) => r.x >= valueLeft - NAME_GAP && r.x < rangeX - 3)) return true;
  const lead = textOf(seg.filter((i) => i.x < valueLeft - NAME_GAP));
  return isName(lead) && !RE_NAME_NOTE.test(lead) && seg.some((i) => i.x >= valueLeft - NAME_GAP && i.x + i.w <= rangeX && !finishes(i));
}
/** The next result: a line with a result, or with a test's name that the dictionary knows. */
function isNextResult(seg: TextItem[], valueLeft: number, rangeX: number): boolean {
  if (hasResult(seg, valueLeft, rangeX)) return true;
  const lead = textOf(seg.filter((i) => i.x < valueLeft - NAME_GAP));
  if (lead === '' || onlyBandWords(lead)) return false;
  const m = matchMarker(lead, { section: '', unit: null, reportNames: [] });
  return m.marker_code !== null || /^(?:no_context|context_conflict|ambiguous_name|unit_conflict)$/.test(m.reason);
}

/**
 * True when anything near a row says its printed range is more than the words on its value line: a band or other words in the range column below, before the next result, or a band
 * above that no result line holds. It leans to true: the words then end in "…" and no bound is read. No other line's words are ever stored. A page is read alone (`rangeRunsOnTop`).
 */
function rangeLooksCut(row: RawRow, lines: Line[], column: (y: number) => [number, number], isHeader: (l: Line) => boolean): boolean {
  const { s } = row;
  if (s.rangeX === null) return false;
  const rangeX = s.rangeX;
  const valueLeft = Math.min(...s.valueRects.map((r) => r.x));
  // a card has one column: only what is under its "Ref:" range counts
  const leftEdge = row.virtual ? rangeX - 3 : Math.max(...s.valueRects.map((r) => r.x + r.w)) - 3;
  const look = (from: number, down: 1 | -1): boolean => {
    let prev = from;
    for (const line of down === 1 ? lines : [...lines].reverse()) {
      if (line.virtual || (line.y - from) * down <= 2.5) continue;
      if ((line.y - prev) * down > RANGE_NEXT_LINE) return false;
      const [x0, x1] = column(line.y);
      const seg = line.items.filter((i) => i.x >= x0 - 1 && i.x < x1 - 1);
      if (seg.length === 0) continue;
      if (isHeader(line) || seg.some((i) => RE_PAGE_FOOTER.test(i.text))) return false;
      const words = textOf(seg.filter((i) => i.x >= leftEdge && i.x + i.w >= rangeX - 3 && !finishes(i)));
      if (down === 1) {
        if (!row.virtual && isBandLine(seg, rangeX)) return true;
        if (isNextResult(seg, valueLeft, rangeX)) return false;
        if (words !== '') return true;
      } else {
        // above, only a band says so: a column caption or a date does not
        if (hasResult(seg, valueLeft, rangeX)) return false;
        if (isBandLine(seg, rangeX) || isBandLabel(textOf(seg)) || (/\d/.test(words) && !RE_DATE.test(words))) return true;
      }
      prev = line.y;
    }
    return false;
  };
  return look(Math.max(row.lastY, ...s.items.map(bottom)), 1) || (!row.virtual && look(Math.min(...s.items.map(bottom)), -1));
}

/** The range column goes on to the line just below the row: another band, or words there that are no result of their own. */
function nextLineGoesOn(row: RawRow, lines: Line[], column: (y: number) => [number, number], isHeader: (l: Line) => boolean): boolean {
  const { s } = row;
  if (s.rangeX === null) return false;
  const from = Math.max(row.lastY, ...s.items.map(bottom));
  // a card has one column: only what is under its "Ref:" range counts
  const leftEdge = row.virtual ? s.rangeX - 3 : Math.max(...s.valueRects.map((r) => r.x + r.w)) - 3;
  for (const line of lines) {
    if (line.virtual || line.y <= from + 2.5) continue;
    if (line.y - from > RANGE_NEXT_LINE) return false;
    const [x0, x1] = column(line.y);
    const seg = line.items.filter((i) => i.x >= x0 - 1 && i.x < x1 - 1);
    if (seg.length === 0) continue;
    if (isHeader(line)) return false;
    if (!row.virtual && isBandLine(seg, s.rangeX)) return true;
    const right = seg.filter((i) => i.x >= leftEdge);
    if (!right.some((i) => i.x + i.w >= s.rangeX! - 3)) return false;
    // another result has its value before the range column; "Female: above 50" reads as a row too, but its number is inside the range column
    if (!row.virtual && structureOf(seg)?.valueRects.some((r) => r.x < s.rangeX! - 3)) return false;
    return !right.every(finishes) && !right.some((i) => RE_PAGE_FOOTER.test(i.text));
  }
  return false;
}

const cut = (words: string): string => `${words.slice(0, MAX_RANGE_TEXT - 1)}\u2026`;
/** True when a range says limits, read as bounds or only printed ("Desirable: < 200"), or opens a band ("Male:"). A date is not a limit. */
const hasLimits = (text: string | null, low: number | null, high: number | null): boolean => low !== null || high !== null || (text !== null && ((RE_LIMIT.test(text) && !RE_DATE.test(text)) || isBandLabel(text)));

/** A result at the foot of a page whose range may go on over the break, and where its value and range columns start. */
export interface OpenRange { row: ParsedRow; valueLeft: number; rangeX: number; /** The mark printed beside the value is "*": a High or Low worked out from it and the limits goes with the limits. */ starred: boolean }

/** True when the page opens, before its first result, with a band in that range column: the range at the foot of the page before may go on there. */
export function rangeRunsOnTop(page: unknown, { valueLeft, rangeX }: Pick<OpenRange, 'valueLeft' | 'rangeX'>): boolean {
  if (!valid(page)) return false;
  for (const line of groupLines(page.items.map((i) => ({ ...i, text: i.text.trim() })).filter((i) => i.text !== ''))) {
    if (hasResult(line.items, valueLeft, rangeX) && structureOf(line.items)) return false;
    if (isBandShaped(textOf(line.items.filter((i) => i.x >= rangeX - 3 && !finishes(i))))) return true;
  }
  return false;
}

/** The same row when its range goes on over a page break: no bounds, and the words end in "…". */
export function cutAtPageBreak({ row, starred }: Pick<OpenRange, 'row' | 'starred'>): ParsedRow {
  const words = row.ref_range_text?.replace(/\u2026$/, '') ?? null;
  return { ...row, flag_printed: starred ? null : row.flag_printed, ref_range_text: words === null || words.length > MAX_RANGE_TEXT ? words : cut(words), ref_low: null, ref_high: null, range_scale_mismatch: false, range_continues: true };
}

/**
 * STORY-117: a line above a row that is not positively known holds the rows under it. Known: a heading of panels, tests and title words; a column head; the laboratory's name or address at
 * the top of the page and the patient's block, both only above the first row; a band or a note that belongs to the row just above; a footer. A line below the last row holds the next page.
 * A page with no row at all (a divider, a cover) with such a line holds the pages after it, until one prints a heading of tests or a blood sample above its own table.
 */
function holdUnderUnknown(raws: RawRow[], plain: readonly { y: number; seg: number | null; items: TextItem[] }[], wrapped: ReadonlySet<TextItem>, page: PositionedText, state: PageState, patient: readonly string[], confirmed: ReadonlySet<number>, explanations: ReadonlySet<number>, running: ReadonlySet<string>, anchored: boolean, /** The page's own block says its sample is urine. */ urine: boolean): void {
  const rowTop = (r: RawRow): number => Math.min(...r.s.items.map(bottom));
  const first = Math.min(...raws.map(rowTop));
  const lines = plain.map((line) => { const items = line.items.filter((i) => !wrapped.has(i)); return { ...line, items, text: textOf(items) }; }).filter((l) => l.items.length > 0);
  const block = (text: string): boolean => isPatientLine(text, patient) || isContactLine(text);
  // a page number is known only with nothing beside it that is not
  const footer = (text: string): boolean => RE_PAGE_FOOTER.test(text) && !RE_YEAR.test(text.replace(RE_PAGE_FOOTER, '|')) && text.replace(RE_PAGE_FOOTER, '|').split('|').map((p) => p.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
    .every((p) => p === '' || isSignature(p) || isContactLine(p) || isLaboratoryName(p) || isPlaceName(p) || isOrdinaryLine(p));
  // the laboratory's name: two words of an organisation, or at the top of the page over its address or the patient's block; a lone "... Lab" right over a table is a section
  const letterhead = (text: string, index: number): boolean => isLaboratoryName(text)
    || (index < 3 && isOrganisationLine(text) && lines.slice(index).some((l) => l.y <= first && (block(l.text) || l.items.some((i) => block(i.text)))));
  const known = (l: (typeof lines)[number], index: number): boolean => (urine && ((l.y < first && RE_URINE_SAMPLE.test(l.text)) || isUrineHeading(l.text))) || footer(l.text) || isColumnLine(l.text) || isKnownSampleLine(l.text, (p) => footer(p) || (l.y < first && block(p))) || isSignature(l.text) || isIgnoredPhrase(l.text) || isOrdinaryLine(l.text) || isMethodLine(l.text) || (isLabelledMethod(l.text) && cellsOf(l.items).length === 1)
    || (/[a-z]/i.test(l.text) && isKnownBand(l.text))
    || (l.y < first && (isReportTitle(l.text) || block(l.text) || letterhead(l.text, index) || l.items.every((i) => block(i.text) || letterhead(i.text, index))));
  // two columns side by side: the line is known when EVERY cell is known on its own, for where it stands. A heading in a cell must be one that cannot be half of a test's name,
  // and a cell that ends in a label or a joining word is completed by the next one, so it does not stand alone.
  const inCells = (l: (typeof lines)[number], index: number): boolean => {
    const cells = cellsOf(l.items);
    return cells.length > 1 && cells.every((items) => {
      const text = textOf(items);
      return !RE_UNFINISHED.test(text) && (known({ ...l, items, text }, index) || isExplainedHeading(text));
    });
  };
  const short = (text: string): boolean => text.length <= 60 && (!/[.]$/.test(text) || text.split(/\s+/).length <= 4);
  const foot = (y: number): boolean => y > page.height * 0.9;
  // the limit is for a long sentence: a line of several short cells is read, unless every short cell of it is known
  const read = (l: (typeof lines)[number], index: number): boolean => short(l.text) || cellsOf(l.items).some((items) => {
    const text = textOf(items);
    return short(text) && (RE_UNFINISHED.test(text) || !(known({ ...l, items, text }, index) || isExplainedHeading(text) || isCoverNotice(text)));
  });

  if (raws.length === 0) {
    if (lines.some((l, index) => read(l, index) && !foot(l.y) && !known(l, index) && !inCells(l, index) && !isKnownHeading(l.text) && !isCoverNotice(l.text))) state.unknown = true;
    return;
  }
  // the hold of an earlier page ends at this page's own heading of tests or blood sample, above its first table
  if (state.unknown && lines.some((l) => l.y < first && (namesTests(l.text) || saysBloodSample(l.text, (p) => footer(p) || block(p))))) state.unknown = false;
  // STORY-124: a page that prints its own patient and its own blood sample above its first row does not go on from unknown words at the foot of the page before
  if (anchored) { state.unknown = false; state.loose = false; state.tail = false; }
  if (state.unknown || state.tail) for (const r of raws) r.held = true;
  if (state.loose) for (const r of raws) if (r.head === null) r.held = true;
  // where the lines that go on from a row have come to: a band may stand on the fourth line of its range
  const reached = new Map<RawRow, number>();
  for (const [index, line] of lines.entries()) {
    const { items, text } = line;
    const above = raws.filter((r) => r.lastY <= line.y + 1 && (line.seg === null || r.seg === line.seg)).sort((a, b) => b.lastY - a.lastY)[0];
    const goesOn = (): void => { if (above !== undefined && line.y - (reached.get(above) ?? above.lastY) <= RANGE_NEXT_LINE) reached.set(above, line.y); };
    if (confirmed.has(line.y) || (anchored && !/[\p{L}\d]/u.test(text))) continue;
    if (known(line, index) || inCells(line, index)) { goesOn(); continue; }
    const trailing = !raws.some((r) => rowTop(r) > line.y) && !foot(line.y);
    if (isKnownHeading(text)) {
      // a test's name alone below the last row may be the first half of a name on the next page
      if (trailing && !isExplainedHeading(text)) { if (anchored) state.tail = true; else state.held = true; }
      continue;
    }
    if (above !== undefined) {
      const near = line.y - (reached.get(above) ?? above.lastY) <= RANGE_NEXT_LINE && otherSpecimens(text).length === 0;
      if (near && (isKnownBand(text) || items.every(finishes) || (RE_NAME_NOTE.test(text) && isPlainNote(text)) || (above.s.rangeX !== null && items.every((i) => i.x >= above.s.rangeX! - 3) && isPlainNote(text)))) { goesOn(); continue; }
    }
    const under = raws.filter((r) => rowTop(r) > line.y && (line.seg === null || r.seg === line.seg));
    // STORY-124: an explanation is of the result above it: it does not hold the rows that the next test's own heading opens
    // a line that heads most pages of the file says nothing of one result more than of another: the same
    const explains = explanations.has(line.y) || (line.y < first && running.has(nameKey(text)) && isPlainTestName(text) && otherSpecimens(text).length === 0 && !hasUnreadLetters(text));
    const heads = line.y < first && running.has(nameKey(text));
    // a plain heading nobody listed is another doubt than old results, another person or sample, or words that may be half of the next row's name
    const plainHeading = !explains && line.seg === null && cellsOf(items).length === 1 && short(text) && !RE_UNFINISHED.test(text) && !RE_HALF_NAME.test(text) && !hasUnreadLetters(text)
      && isPlainTestName(text) && otherSpecimens(text).length === 0 && !labelsSample(text) && !block(text) && !/[\d:]/.test(text) && RE_SECTION_WORD.test(text) && !RE_COMPARES.test(text);
    const next = plainHeading ? [...under].sort((a, b) => rowTop(a) - rowTop(b))[0] : undefined;
    for (const r of under) if (!explains || !(heads || (r.head !== null && r.head.y >= line.y))) { if (plainHeading && !(r === next && mayBeItsName(text, r))) { (r.unheard ??= []).push(line.y); (r.unheardText ??= []).push(text); } else r.held = true; }
    // security L2: a short line under the last row that says the results above are older, or another person's, holds them (a doctor's name often stands there, so no other line does). "Previous results" alone is the heading of what comes next
    if (trailing && under.length === 0 && short(text) && !RE_OLD_RESULTS.test(text) && !RE_PREVIOUS_OR_CONTROL.test(text) && (speaksOfOtherResults(text) || RE_NOT_THESE.test(text))) for (const r of raws) r.held = true;
    if (under.length > 0 || !trailing) continue;
    if (!read(line, index)) continue;
    if (explains || isPlainTestName(text)) state.loose = true;
    else if (anchored) state.tail = true;
    else state.held = true;
  }
}

/** Together with the row's name the line above it gives a test, and another one than the name alone: it may be the first half of the name. */
function mayBeItsName(text: string, r: RawRow): boolean {
  const ctx = { section: '', unit: r.s.unit_text, reportNames: [] };
  const whole = matchMarker(`${text} ${r.s.name}`, ctx); const alone = matchMarker(r.s.name, ctx);
  return (whole.marker_code ?? whole.suggestion) !== null && (whole.marker_code ?? whole.suggestion) !== alone.marker_code;
}

/** STORY-124: the lines (as `nameKey` writes them) that more than half of the pages of a file print, and at least two: its running head and foot. */
export function runningLines(pages: readonly unknown[]): Set<string> {
  const seen = new Map<string, number>();
  for (const page of pages) if (valid(page)) for (const k of new Set(groupLines(page.items).map((l) => nameKey(textOf(l.items))))) seen.set(k, (seen.get(k) ?? 0) + 1);
  return new Set([...seen].filter(([k, n]) => k !== '' && n >= 2 && n * 2 > pages.length).map(([k]) => k));
}

/**
 * STORY-124: true when a heading with a blood sample is the heading of the row right under it: a known panel; or the same test, by the dictionary; or a heading that says nothing the row's own
 * label does not say again (each of its words, or the first letters of words that stand together there). "HDL - Serum" over "CHOLESTEROL" is none of these and stays half of a name.
 */
function opensRow(name: string, text: string, sample: string, row: Structure, /** The page prints its own patient and sample above its table. */ ownPage: boolean): boolean {
  const bracket = /^(.+?)\s*\(([^()]+)\)$/.exec(name);
  name = name.replace(/\s*-?\s*\b(?:quantitative|qualitative)\b\s*$/i, '').trim() || name;
  // the second half of a differential count
  if (/^absolute (?:wbc |leu[ck]ocyte )?counts?$/i.test(name) && /^absolute\b/i.test(row.name)) return true;
  // security M1 (1 Jan 2027): a heading vouches for its rows only when every word of it is known, also those in brackets ("Spouse Profile", "Kidney Function Test (Partner)" say more)
  if (bracket !== null && isPanelHeading(bracket[1]!) && (isKnownHeading(bracket[2]!) || isMethodLine(bracket[2]!)) && otherSpecimens(name).length === 0) return true;
  if (isPanelHeading(name) || isListedPanel(name) || (isExplainedHeading(name) && namesTests(name))) return true;
  if (ownPage && listsItsTests(name)) return true;
  const ctx = { section: text, specimen: sample, unit: row.unit_text };
  const code = matchMarker(name, ctx).marker_code;
  const own = matchMarker(row.name, ctx).marker_code;
  if (code !== null && own === code) return true;
  // the short name alone, when the words behind it are misspelt or say more ("LDH (Lactate ...)"): none of them may point to another test
  const short = /^([^()]+?)\s*\(([^()]+)\)(.*)$/.exec(name);
  const said = new Set([...nameKey(row.name).split(' '), ...(own === null ? [] : namesOfTest(own))]);
  if (own !== null && short !== null && nameKey(`${short[2]!} ${short[3]!}`).split(' ').every((w) => w === '' || said.has(w) || isKnownHeading(w) || (w.length >= 6 && [...said].some((x) => withinOne(w, x)))) && isPlainTestName(name) && otherSpecimens(name).length === 0 && matchMarker(short[1]!, ctx).marker_code === own && [own, null].includes(matchMarker(short[2]!, ctx).marker_code) && matchMarker(short[3]!, ctx).marker_code === null) return true;
  const label = nameKey(row.name).split(' ');
  const initials = label.map((w) => w[0]!).join('');
  return isPlainTestName(name) && /[a-z]{2}/i.test(name) && nameKey(name).split(' ').every((w) => label.includes(w) || (w.length >= 3 && initials.includes(w)));
}

/** The rows of a page and the state the next page continues from; null when the page cannot be read (not an object, items not a list, a bad box). Never throws. */
export function readPage(page: unknown, carry?: PageState, /** The apps' read (values.ts) gives the patient's name, as `nameKey` words: every line above a row must then be known. */ knownContext: readonly string[] | null = null, /** `runningLines` of the file. */ running: ReadonlySet<string> = new Set()): { rows: ParsedRow[]; state: PageState; open: OpenRange[] } | null {
  try {
    if (!valid(page)) return null;
    const state: PageState = { title: carry?.title ?? null, panel: carry?.panel ?? null, reportNames: [...(carry?.reportNames ?? [])], sample: carry?.sample ?? null, held: carry?.held === true, unknown: carry?.unknown === true, loose: carry?.loose === true, tail: carry?.tail === true };
    const orphans: Orphan[] = [];
    // a sample named below the table (H-A): the rows above it with no sample stated for them are of that sample
    let bloodStated = false; let namedLater: string | null = null;
    // STORY-125: the last sample line of this page; one of an earlier page is not this page's word
    let sampleLine: string | null = null; let labelled: string | null = null; // `labelled`: the last one that is a labelled line ("Sample Type : Serum"), and not a heading or a note
    // security N1: any line that is no result row and names another specimen, whatever its length or wording, holds every row of the page
    let otherNamed = false;
    // STORY-124: another specimen named only by another test's own heading ("... - Urine") or in an explanation: it holds the rows that do not stand under a blood heading of their own
    let otherSoft = false;
    const confirmed = new Set<number>(); const explanations = new Set<number>();
    let pending: (TestHead & { name: string }) | null = null; let head: TestHead | null = null; let otherHead = false;
    let told: TextItem | null = null; // the last line of an explanation
    // under the head of a table, or a heading confirmed by its row, until something else is printed: what stands in its columns is a result
    let inTable: Columns | null = null; let tableEnd = 0;
    let explainedAt: number | null = null; let oldSaid = false;
    const unstated: RawRow[] = [];
    const items = page.items.map((i) => ({ ...i, text: i.text.trim() })).filter((i) => i.text !== '');
    const { lines: cards, used } = cardLines(items);
    const lines = [...groupLines(items.filter((i) => !used.has(i))), ...cards].sort((a, b) => a.y - b.y);

    // header lines of the tables ("Test | Result | Unit | Reference Range"), to cut two-column pages apart
    const headers: HeaderLine[] = [];
    const isHeader = (l: Line): boolean => !l.virtual && l.items.some((i) => HEADER_TEST.test(i.text)) && l.items.some((i) => HEADER_RESULT.test(i.text));
    for (const l of lines) if (isHeader(l)) headers.push({ y: l.y, cols: columnsOf(l), starts: l.items.filter((i) => HEADER_TEST.test(i.text)).map((i) => i.x).sort((a, b) => a - b) });
    // one table, with the patient's own line and a blood sample above it ("Sample Type : Serum"), and no other sample: both speak of the whole page
    // another sample named on this page by anything but a heading of its own test or running text: no row of it is sure of its own
    const otherSample = knownContext !== null && lines.some((l) => { const t = textOf(l.items); return !l.virtual && testHeading(t) === null && !isPatientLine(t, knownContext) && !(isRunningText(t) && !labelsSample(t)) && (namesAnotherSample([t]) || namesAnotherMaterial([t])); });
    const columns = headers.length === 1 ? headers[0]!.cols : null;
    // the patient's own line stands above the head of the one table: the lines under that head are read by its columns
    let ownPage = false;
    const pageSample = ((): string | null => {
      if (knownContext === null || knownContext.length === 0 || columns === null) return null;
      const block = (part: string): boolean => isPatientLine(part, knownContext) || RE_PAGE_FOOTER.test(part);
      const above = lines.filter((l) => !l.virtual && l.y < headers[0]!.y).map((l) => textOf(l.items));
      const name = ` ${knownContext.join(' ')} `;
      ownPage = above.some((t) => isPatientLine(t, knownContext) && ` ${nameKey(t)} `.includes(name));
      if (otherSample || !ownPage || lines.some((l) => { const t = textOf(l.items), from = RE_SAMPLE_LINE.test(t) ? 0 : t.search(RE_SAMPLE_LABEL); return from >= 0 && otherSpecimens(t.slice(from)).length > 0; })) return null;
      const said = above.find((t) => saysBloodSample(t, block));
      return said === undefined ? null : said.slice(Math.max(0, RE_SAMPLE_LINE.test(said) ? 0 : said.search(RE_SAMPLE_LABEL)));
    })();
    // the same for urine: the page's own block says "Sample Type : Urine" and no line labels a sample of anything else. It speaks only for tests that are made in urine and nothing else
    const urinePage = ownPage && knownContext !== null && !lines.some((l) => { const t = textOf(l.items), from = RE_SAMPLE_LINE.test(t) ? 0 : t.search(RE_SAMPLE_LABEL); return from >= 0 && !RE_URINE_SAMPLE.test(t) && (RE_BLOOD.test(t.slice(from)) || otherSpecimens(t.slice(from)).some((x) => x !== 'urine')); })
      && lines.some((l) => !l.virtual && l.y < headers[0]!.y && RE_URINE_SAMPLE.test(textOf(l.items)));
    const inUrineOnly = (code: string | null): boolean => { const made = code === null ? undefined : entryOf(code)?.specimen; return urinePage && made !== undefined && made.length === 1 && made[0] === 'urine'; };
    /** On such a page a value stands in its column: a limit in the range column, or in a table inside an explanation, is no result. */
    const inColumn = (st: Structure): boolean => !ownPage || columns === null || (st.items[0]!.x < columns.value - COLUMN_SLACK && st.valueRects.some((v) => v.x + v.w > columns.value - COLUMN_SLACK && v.x < Math.min(columns.unit ?? Infinity, columns.range ?? Infinity) - 1));
    const startsFor = (y: number): number[] => {
      const next = headers.find((h) => h.y > y + 1 && h.y - y <= 28);
      if (next) return next.starts;
      const before = [...headers].reverse().find((h) => h.y <= y + 1);
      return before ? before.starts : [];
    };

    const raws: RawRow[] = [];
    // STORY-117: every part of a line that is no row, to ask below whether it is known
    const plain: { y: number; seg: number | null; items: TextItem[] }[] = [];
    const wrapped = new Set<TextItem>();
    const panels: (string | null)[] = [state.panel];
    const lastRow: (RawRow | null)[] = [];
    for (const line of lines) {
      if (isHeader(line)) {
        // STORY-117: a table's head is skipped as a row, but a cell of it that is no column word ("Previous Result") is read like any other line
        if (!isColumnLine(line.items.map((i) => i.text).join(' '))) plain.push({ y: line.y, seg: null, items: line.items });
        inTable = headers.find((h) => h.y === line.y)?.cols ?? null; tableEnd = line.y;
        continue;
      }
      const starts = line.virtual ? [] : startsFor(line.y);
      const segs: TextItem[][] = starts.length >= 2 ? starts.map(() => []) : [[]];
      for (const it of line.items) {
        let k = 0;
        if (starts.length >= 2) starts.forEach((s, idx) => { if (it.x >= s - 1) k = idx; });
        segs[k]!.push(it);
      }
      const structures = segs.map((seg) => (seg.length === 0 ? null : structureOf(seg)));
      // a wide gap ends it: what stands far under a table is not of it
      if (inTable !== null && line.y - tableEnd > TABLE_GAP) inTable = null;
      const table = inTable ?? (ownPage && pending !== null ? columns : null);
      if (structures.length === 1 && table !== null && !line.virtual && !RE_PAGE_FOOTER.test(textOf(line.items)) && !isLabelledMethod(textOf(line.items))) {
        // the shapes a row is known by first; its columns when none fits, or when they say a unit the shape did not see
        const misplaced = structures[0] !== null && !inColumn(structures[0]!);
        const byColumns = structures[0] === null || misplaced || (ownPage && structures[0]!.unit_text === null && !structures[0]!.unreadable) ? rowByColumns(line.items, table) : null;
        if (byColumns !== null && (structures[0] === null || misplaced || byColumns.unit_text !== null)) structures[0] = byColumns;
      }
      if (structures.length === 1 && structures[0] && !line.virtual && line.y > (headers[0]?.y ?? 0) && (!inColumn(structures[0]) || (ownPage && isLabelledMethod(textOf(line.items))))) structures[0] = null;
      // which specimen the rows are from. A sample line counts wherever it stands, in a line of any length; what it names lasts until a sample line names blood; no heading ends it, however specific
      const whole = line.items.map((i) => i.text).join(' ');
      const at = RE_SAMPLE_LINE.test(whole) ? 0 : whole.search(RE_SAMPLE_LABEL);
      if (at >= 0) {
        const said = whole.slice(at);
        if (otherSpecimens(said).length > 0 || RE_BLOOD.test(said)) { sampleLine = said; labelled = said; }
        if (otherSpecimens(said).length > 0) { state.sample = said; namedLater ??= said; }
        else if (RE_BLOOD.test(said)) { state.sample = null; bloodStated = true; }
      }
      // STORY-124: the heading of a test, and the explanation under a result. Only on a page of one table, and only a line of one cell
      const plainLine = !line.virtual && structures.every((x) => x === null);
      const single = headers.every((h) => h.starts.length < 2) && !line.virtual;
      const title = single && plainLine && cellsOf(line.items).length === 1 ? testHeading(whole) : null;
      let soft = title !== null && !title.blood;
      const stated = pageSample !== null;
      if (single && plainLine) {
        const first: TextItem = line.items[0]!;
        const inside: boolean = told !== null && first.y - told.y <= 2 * told.h && Math.abs(first.h - told.h) <= 0.5 && Math.abs(first.x - told.x) <= 30;
        // what stands in the range column is a band ("High : > 240"), not the head of an explanation
        const inRange = ownPage && columns !== null && columns.range !== null && first.x >= columns.range - COLUMN_SLACK;
        if (title === null && !inRange && raws.length > 0 && isExplanation(whole, inside, stated)) { explanations.add(line.y); told = first; inTable = null; if (isExplanation(whole, false, stated)) soft = true; } else told = null;
        const ofATable = isMethodLine(whole) || isLabelledMethod(whole) || !/\p{L}/u.test(whole) || (columns !== null && first.x >= (columns.unit ?? columns.range ?? Infinity) - COLUMN_SLACK);
        if (title !== null) { head = null; otherHead = !title.blood; pending = title.blood ? { y: line.y, text: whole, name: title.name, sample: title.sample } : null; }
        // the page has said the sample: a heading need not
        else if (pageSample !== null && !explanations.has(line.y) && !ofATable && whole.length <= 90 && cellsOf(line.items).length === 1) { pending = { y: line.y, text: whole, name: whole, sample: pageSample }; }
        else if (!ofATable) pending = null;
        // any line that is not of a row or a heading ends the table until a heading opens the next part
        if (ownPage ? isRunningText(whole) || whole.length > 90 : !ofATable && title === null && pending === null) inTable = null;
      } else told = null;
      const loose = segs.filter((seg, s) => seg.length > 0 && !structures[s]).map((seg) => seg.map((i) => i.text).join(' '));
      for (const text of structures.every((x) => x === null) ? [whole] : loose) {
        // a long list with commas under a result ("Fever, heavy exercise, a long journey, ...") is an explanation as well, on a page that says its own sample and labels no other
        const listing = stated && raws.length > 0 && text.length > 60 && (text.match(/,/g)?.length ?? 0) >= 2 && !labelsSample(text);
        if (otherSpecimens(text).length > 0) { if (soft || listing) otherSoft = true; else otherNamed = true; if (!listing && RE_SPECIMEN_WORD.test(text) && !RE_BLOOD.test(text)) { state.sample = text; if (!explanations.has(line.y)) sampleLine = text; } }
        // in running text under a result it speaks of this page; a page that prints its own patient and sample does not go on from it
        if (RE_OLD_RESULTS.test(text)) { if (stated && explanations.has(line.y)) oldSaid = true; else state.held = true; }
        if (text.length <= 60 && RE_EXPLAINING.test(text)) explainedAt = line.y;
      }
      // what a line that is no row says about the rows below it: which specimen they are from, and whether they are old or control results
      if (structures.every((x) => x === null)) {
        const short = whole.length <= 60 && (!/[.]$/.test(whole) || whole.split(/\s+/).length <= 4) && !RE_PAGE_FOOTER.test(whole) && line.y <= page.height * 0.9;
        if (at < 0 && short && otherSpecimens(whole).length > 0) { state.sample = whole; if (!explanations.has(line.y)) sampleLine = whole; }
        // old and control results stay held to the end of the file: no heading ends them
        if (short && RE_PREVIOUS_OR_CONTROL.test(whole)) state.held = true;
      }
      if (inTable !== null) tableEnd = line.y;
      if (!line.virtual) {
        if (structures.every((x) => x === null)) plain.push({ y: line.y, seg: null, items: line.items });
        else segs.forEach((seg, s) => { if (seg.length > 0 && !structures[s]) plain.push({ y: line.y, seg: s, items: seg }); });
      }
      segs.forEach((seg, s) => {
        if (seg.length === 0) return;
        const st = structures[s];
        if (st) {
          if (pending !== null && single) {
            const opened: boolean = opensRow(pending.name, pending.text, pending.sample, st, pageSample !== null);
            // a heading that is not this row's may still head the rest of the table; one that is no heading of it changes nothing
            head = opened ? pending : null;
            if (inTable === null && ownPage) inTable = columns;
            tableEnd = line.y;
            if (head !== null) {
              confirmed.add(head.y);
              state.sample = null; sampleLine = labelled; // the sample of another test's heading ends here
              if (state.title !== null && testHeading(state.title)?.blood === false) state.title = null;
              panels[0] = head.text;
            }
            pending = null;
          }
          const panel = panels[s] ?? panels[0] ?? null;
          const section = head !== null ? head.text : [...new Set([state.title, panel].filter((x): x is string => !!x))].join(' ');
          const headings = [state.sample, state.title, panel].filter((x): x is string => !!x);
          const raw: RawRow = { cues: { panel, title: state.title, line: sampleLine ?? pageSample ?? (urinePage ? 'Urine' : null), other: state.sample !== null }, head, titled: head !== null || otherHead, s: st, section, panel, lastY: line.y, seg: s, headings, held: state.held || oldSaid || (explainedAt !== null && !(head !== null && head.y > explainedAt)) || line.odd === true, virtual: line.virtual, listed: ownPage && table !== null };
          raws.push(raw); lastRow[s] = raw;
          if (state.sample === null && !bloodStated && head === null) unstated.push(raw);
          return;
        }
        // the first words of a line that is no row, in the name column, may be the rest of a name whatever follows them (H-B)
        if (seg.length !== 1) { if (!RE_SAMPLE_LINE.test(seg[0]!.text)) orphans.push({ text: seg[0]!.text, x: seg[0]!.x, y: line.y }); return; }
        const text = seg[0]!.text;
        const prev = lastRow[s] ?? null;
        if (prev && line.y - prev.lastY <= (ownPage ? 15 : 13) && isNameWrap(seg[0]!, prev.s)) {
          wrapped.add(seg[0]!);
          // the whole printed name goes into the source line too, so that the person sees it (STORY-124)
          if (ownPage) prev.wrap = [prev.wrap, text].filter(Boolean).join(' ');
          prev.s.name = `${prev.s.name} ${text}`; prev.s.rects.push({ x: seg[0]!.x, y: seg[0]!.y, w: seg[0]!.w, h: seg[0]!.h }); prev.lastY = line.y;
          return;
        }
        if (!RE_SAMPLE_LINE.test(text)) orphans.push({ text, x: seg[0]!.x, y: line.y });
        if (text.length > 60 || /[.]$/.test(text) || RE_PAGE_FOOTER.test(text) || line.y > page.height * 0.9 || /[|]/.test(text)) return;
        // a section cue only from a real section header: all capitals, a line the table's column header ("Test | Result | ...") follows, or a panel name the dictionary lists. Any other short
        // line (a stray note such as "Urine sample collected separately") is not a header: it steers nothing, and a bare name under it is left for review.
        if (soft && title !== null) { panels[s] = text; lastRow[s] = null; }
        const caps = text === text.toUpperCase() && /[A-Z]/.test(text);
        if (!caps && !headers.some((h) => h.y > line.y + 1 && h.y - line.y <= 28) && !KNOWN_PANELS.has(nameKey(text))) return;
        if (caps) state.title = text;
        panels[s] = text;
        lastRow[s] = null;
      });
    }
    if (oldSaid) state.tail = true;
    state.panel = panels[0] ?? null;
    if (namedLater !== null) for (const r of unstated) { r.headings.push(namedLater); r.cues.other = true; }

    // on the patient's own page a range is what stands in the range column. It is whole when nothing stands there under it before the next row, nor above it that is not plainly of the row before:
    // a band on the "Method:" line of that row is its own, and so are the bands right under that one, when this row's own range is a limit and no band. Lines are never joined (clinical, 24 Dec 2026)
    const rangeEdge = ownPage && columns !== null && columns.range !== null ? columns.range - COLUMN_SLACK : null;
    if (rangeEdge !== null) {
      const inRange = (l: Line): boolean => !l.virtual && l.items.some((i) => i.x >= rangeEdge);
      for (const [n, r] of raws.entries()) {
        if (!r.listed || r.s.rangeX === null || /\p{L}{3}/u.test(r.s.ref_range_text ?? '')) continue;
        const from = n === 0 ? headers[0]!.y : raws[n - 1]!.lastY, top = bottom(r.s.items[0]!);
        const to = raws[n + 1] === undefined ? Infinity : bottom(raws[n + 1]!.s.items[0]!);
        let under = r.lastY; let goesOn = false;
        for (const l of lines) if (l.y > r.lastY + 1 && l.y < to - 2.5 && !explanations.has(l.y) && !confirmed.has(l.y)) { if (l.y - under > RANGE_NEXT_LINE) break; under = l.y; if (inRange(l)) { goesOn = true; break; } }
        const above = lines.filter((l) => l.y > from + 1 && l.y < top - 2.5 && inRange(l));
        const ofTheRowBefore = above.length === 0 || (n > 0 && isLabelledMethod(textOf(above[0]!.items.filter((i) => i.x < rangeEdge))) && above.every((l, k) => k === 0 || l.y - above[k - 1]!.y <= RANGE_NEXT_LINE));
        // a list of named tiers right under the row before, and a bare range here: a tier list has no tier without its name
        const tiers = n > 0 && above.length > 0 && /\p{L}{3}/u.test(raws[n - 1]!.s.ref_range_text ?? '') && r.s.ref_low !== null && r.s.ref_high !== null && /\d/.test(textOf(above.at(-1)!.items))
          && above.every((l, k) => l.y - (k === 0 ? bottom(raws[n - 1]!.s.items[0]!) : above[k - 1]!.y) <= RANGE_NEXT_LINE);
        if (!goesOn && (ofTheRowBefore || tiers)) r.ranged = true;
      }
    }

    for (const r of raws) {
      const column = (y: number): [number, number] => {
        const starts = startsFor(y);
        return starts.length >= 2 ? [r.seg === 0 ? -Infinity : starts[r.seg] ?? Infinity, starts[r.seg + 1] ?? Infinity] : [-Infinity, Infinity];
      };
      const words = r.s.ref_range_text;
      if (r.s.reversed || !hasLimits(words, r.s.ref_low, r.s.ref_high)) continue;
      if (r.ranged === true) continue;
      const looksCut = rangeLooksCut(r, lines, column, isHeader);
      // where the next test's name settles that the line below is not ours, the words stand as they are; the bounds are still not read
      if (!looksCut && !((r.s.ref_low !== null || r.s.ref_high !== null) && nextLineGoesOn(r, lines, column, isHeader))) continue;
      r.s.ref_low = null;
      r.s.ref_high = null;
      r.rangeContinues = true;
      if (looksCut && words !== null && words.length <= MAX_RANGE_TEXT) r.s.ref_range_text = cut(words);
    }

    const free = (r: RawRow, y: number): boolean => confirmed.has(y) || (explanations.has(y) && (y > bottom(r.s.items[0]!) || (r.head !== null && r.head.y > y)));
    const names = [...state.reportNames, ...raws.map((r) => r.s.name)];
    // the gate (DOCUMENT_PIPELINE 6.6): a marker, or a unit with a printed range; a numeric marker also needs a unit or a range. A name the dictionary knows but cannot decide (a bare
    // "Glucose" with no section cue, "Neut" with no unit) is kept with marker_code null, so it reaches review and does not vanish.
    const ownColumn = (r: RawRow): boolean => r.listed && columns !== null && Math.abs(r.s.valueRects[0]!.x - columns.value) <= 2 * COLUMN_SLACK && Math.abs(r.s.items[0]!.x - columns.name) <= COLUMN_SLACK && !isLabelledMethod(textOf(r.s.items));
    const gated = raws.map((r) => {
      const s = r.s;
      const beside = neighbour(r, orphans, headers, raws, free);
      const matched = matchMarker(s.name, { section: r.section, specimen: r.head?.sample ?? (urinePage ? 'Urine' : null), unit: s.unit_text, reportNames: names, headings: r.headings });
      const m = beside === 'split' && matched.marker_code !== null ? { marker_code: null, review: true, suggestion: null, reason: 'split_name' } : matched;
      const entry = m.marker_code ? entryOf(m.marker_code) : undefined;
      const undecided = m.marker_code === null && /^(?:no_context|context_conflict|ambiguous_name|unit_conflict|split_name)$/.test(m.reason);
      const kept = !(m.marker_code === null && !undecided && !(s.unit_text !== null && s.ref_range_text !== null) && !ownColumn(r) && !(r.titled && (s.unit_text !== null || s.ref_low !== null || s.ref_high !== null)))
        && !(entry && entry.value_type === 'numeric' && s.unit_text === null && s.ref_range_text === null && !s.unreadable && !ownColumn(r));
      return { r, beside, m, entry, kept };
    });
    // STORY-117: a line that yields no value is a line like any other ("Day 1", "January 2025")
    const dropped = gated.filter((g) => !g.kept && !g.r.virtual).map((g) => ({ y: g.r.lastY, seg: g.r.seg, items: g.r.s.items }));
    if (knownContext !== null) holdUnderUnknown(gated.filter((g) => g.kept).map((g) => g.r), [...plain, ...dropped].sort((a, b) => a.y - b.y), wrapped, page, state, knownContext, confirmed, explanations, running, pageSample !== null || urinePage, urinePage);
    const rows: ParsedRow[] = [];
    // the lowest result of each column, when its range has limits
    const foot = new Map<number, OpenRange | null>();
    for (const { r, beside, m, entry, kept } of gated) {
      if (!kept) continue;
      const s = r.s;
      const code = m.marker_code;
      // a range in another scale than the value: no bounds, so no High or Low comes from it; the printed words stay, and so does the laboratory's own letter
      const own = !otherSample && (pageSample !== null || inUrineOnly(code)) && ownColumn(r);
      const scaled = rangeScaleMismatch(code, s.unit_text, s.ref_range_text, s.ref_low, s.ref_high)
        && !(own && columns!.unit !== null && columns!.range !== null && s.items.some((i) => i.text === s.unit_text && Math.abs(i.x - columns!.unit!) <= COLUMN_SLACK) && rangeKeepsItsUnit(code!, s.unit_text, s.ref_range_text, s.ref_low, s.ref_high, POSSIBLE[code!]));
      const low = scaled ? null : s.ref_low; const high = scaled ? null : s.ref_high;
      let flag: 'H' | 'L' | null = null;
      if (s.flag === 'H' || s.flag === 'L') flag = s.flag;
      else if (s.flag === '*' && s.value !== null) flag = high !== null && s.value > high ? 'H' : low !== null && s.value < low ? 'L' : null;
      const key = nameKey(s.name);
      const misspelling = !!entry && entry.misspellings.some((x) => nameKey(x) === key) && !entry.synonyms.some((x) => nameKey(x) === key);
      const doubted = r.held || (otherNamed && !inUrineOnly(code)) || (otherSoft && r.head === null) || (beside !== null && (r.unheard === undefined || neighbour(r, orphans.filter((o) => !r.unheard!.includes(o.y)), headers, raws, free) !== null)) || RE_HALF_NAME.test(s.name);
      const row: ParsedRow = {
        raw_text: (r.wrap === undefined ? s.items.map((i) => i.text) : [...s.items.filter((i) => i.x < s.valueRects[0]!.x).map((i) => i.text), r.wrap, ...s.items.filter((i) => i.x >= s.valueRects[0]!.x).map((i) => i.text)]).join(' '), raw_name: s.name, marker_code: code, value_text: s.value_text, value: s.value, qualifier: s.qualifier,
        unit_text: s.unit_text, ref_range_text: s.reversed ? null : s.ref_range_text, ref_low: low, ref_high: high, range_scale_mismatch: scaled, ...(s.flag === null ? {} : { marked: true }), range_continues: r.rangeContinues === true, flag_printed: flag, value_unreadable: s.unreadable, range_reversed: s.reversed, page: page.page,
        bbox: toBox(s.rects, page), value_bbox: toBox(s.valueRects, page), panel: r.panel, cues: { ...r.cues, name: s.name },
        match: { reason: m.reason, review: m.review, misspelling, suggestion: m.suggestion, ...(m.names ? { names: m.names } : {}) },
        ...(inUrineOnly(code) && ownColumn(r) ? { own_context: 'page' as const } : !otherSample && (pageSample !== null || r.head !== null) ? { own_context: pageSample !== null && ownColumn(r) ? 'page' as const : 'heading' as const } : {}),
        held: r.unheard !== undefined || doubted,
        ...(r.unheard !== undefined && !doubted ? { heading_unknown: true as const, unknown_heading: r.unheardText!.join(' / ') } : {}),
      };
      rows.push(row);
      foot.set(r.seg, s.rangeX !== null && !s.reversed && hasLimits(s.ref_range_text, row.ref_low, row.ref_high) ? { row, valueLeft: Math.min(...s.valueRects.map((v) => v.x)), rangeX: s.rangeX, starred: s.flag === '*' } : null);
    }
    rows.sort((a, b) => a.bbox[1] - b.bbox[1] || a.bbox[0] - b.bbox[0]);
    state.reportNames = names;
    return { rows, state, open: [...foot.values()].filter((o): o is OpenRange => o !== null) };
  } catch {
    return null; // an unreadable page yields nothing; the caller lists it
  }
}

/** The rows of one page; [] for a page that cannot be read. The input is not changed. */
export function parsePage(text: PositionedText, carry?: PageState): ParsedRow[] {
  return readPage(text, carry)?.rows ?? [];
}

