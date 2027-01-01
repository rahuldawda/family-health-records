// S5-A2 (STORY-012, STORY-015, STORY-016, STORY-018): the rows of one text-layer page, as printed. Pure: no I/O, no logging, nothing read from outside the page it is given.
// A row is kept only with a dictionary marker, or with a recognised unit and a printed range (DOCUMENT_PIPELINE 6.6). Nothing is guessed: a range that is not printed stays null,
// "Nil" is text and never 0, and a name the dictionary does not print is kept with marker_code null. Contract: docs/testing/s5/S5-A2.md.
import { WHEN, hasUnreadLetters, isColumnLine, isContactLine, isCoverNotice, isExplainedHeading, isIgnoredPhrase, isKnownHeading, isKnownSampleLine, isLaboratoryName, isMethodLine, isOrdinaryLine, isOrganisationLine, isPatientLine, isPlaceName, isReportTitle, isSignature, namesTests, saysBloodSample } from './known-context.ts';
import { isPanelHeading, matchMarker, mayBePartOfName, nameKey, otherSpecimens } from './matching.ts';
import type { SampleCues } from './sample.ts';
import { dictEntries, entryOf, foldUnit, rangeScaleMismatch } from './units.ts';

export interface TextItem { text: string; x: number; y: number; w: number; h: number }
/** Points, origin top-left, `y` the top of the item. */
/** An image painted on the page (points, origin top-left). Optional: the adapter reports it so that an OCR layer over a scanned page is told apart from born-digital text (text-source.ts). */
export interface PageImage { x: number; y: number; w: number; h: number }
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
  /** the range column goes on to a second line (a list of bands): no bound is read, and the row waits */
  range_continues?: boolean;
  /** how the name matched (matching.ts `reason` and whether the printed name is a listed misspelling): used by the confidence score */
  match: { reason: string; review: boolean; misspelling: boolean; suggestion: string | null };
  /** something around the row says a person must look: a line that may be part of its name, or a "previous" or "control" heading */
  held: boolean;
}
/** What one page hands to the next: the document title, the panel a table continues under, and the names of the rows seen so far (the report's other names). */
export interface PageState { title: string | null; panel: string | null; reportNames: string[]; /** The last line that named another specimen; only a sample line naming blood ends it, never a heading. */ sample: string | null; /** Under a "previous" or "control" heading. */ held: boolean; /** A page with no result row carried a line that is not known (the apps' read). */ unknown: boolean }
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
/** A name that ends here goes on somewhere else. */
const RE_HALF_NAME = /[,/&(\u2013-]\s*$/;
const RE_SAMPLE_LINE = /^(?:sample|specimen)(?:\s+type)?\s*[:-]?(?:\s|$)/i;
const RE_PREVIOUS_OR_CONTROL = /\b(?:previous|control|last visit|(?:last|past|prior|earlier) results?)\b/i;
/** Old, historical or QC results said in any line, however long (security N3). "previous reports" alone is a footer's advice and is not one of them. */
const RE_OLD_RESULTS = /\b(?:(?:previous|old|past|prior|earlier) (?:results?|values?|data)|result history|historical|results? dated|internal qc|trends? (?:analysis|report|chart|graph)|cumulative (?:report|results?))\b/i;
/** A short line that opens an explanation: a row below it on the same page may be an example or a limit, not a result (in v1 a wrong row cannot be removed from a chart, so it waits). */
const RE_EXPLAINING = /^(?:interpretation|interpretive|interpretative|guidelines?)\b/i;
/** Words that introduce a specimen in any wording (security N1): a line naming another specimen with one of them also holds what follows on later pages. */
const RE_SPECIMEN_WORD = /\b(?:sample|specimen|material)\b/i;
/** A sample label anywhere in a line, however long: "..., Sample Type: Urine, ...". */
const RE_SAMPLE_LABEL = /\b(?:sample|specimen)(?:\s+type)?\s*[:-]/i;
/** What a sample line says when the sample is blood; only this ends another specimen. */
const RE_BLOOD = /\b(?:blood|serum|plasma|edta)\b/i;

// graded results as the dictionary lists them, plus the two the dictionary's range note names as text values
const ORDINALS = new Set<string>();
for (const e of dictEntries) for (const v of ((e as unknown as { ordinal_values?: string[] }).ordinal_values ?? [])) ORDINALS.add(v.toLowerCase());
for (const w of ['occasional', 'few']) ORDINALS.add(w);
const isOrdinal = (t: string): boolean => ORDINALS.has(t.toLowerCase()) || /^\d\+$/.test(t) || /^\+{1,4}$/.test(t);
const KNOWN_UNITS = new Set<string>();
for (const e of dictEntries) for (const u of e.accepted_units) if (u.unit !== '') KNOWN_UNITS.add(foldUnit(u.unit));
const isUnitSpan = (s: string): boolean => KNOWN_UNITS.has(foldUnit(s)) || (!/\s/.test(s) && RE_UNIT_SHAPE.test(s));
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

// ---------- the page
interface Line { y: number; items: TextItem[]; virtual: boolean; /** A card with a line that is neither its name, value nor unit. */ odd?: boolean }
interface HeaderLine { y: number; starts: number[] }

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

interface RawRow { cues: Omit<SampleCues, 'name'>; s: Structure; section: string; panel: string | null; lastY: number; seg: number; headings: string[]; held: boolean; virtual: boolean; rangeContinues?: boolean }
/** A single line that belongs to no row and was not used as anything else yet. */
interface Orphan { text: string; x: number; y: number }

/** A line about one line above or below the row, in its name column, that may be the rest of its name (security H-B): 'split' when it shares a word with a test name, 'beside' otherwise.
 *  A known panel heading with a clear gap is only a heading. */
function neighbour(r: RawRow, orphans: readonly Orphan[], headers: readonly HeaderLine[], rows: readonly RawRow[]): 'split' | 'beside' | null {
  if (r.virtual) return null;
  const name = r.s.items[0]!;
  const h = name.h > 0 ? name.h : 10;
  let found: 'beside' | null = null;
  for (const o of orphans) {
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
    if (isMethodLine(o.text)) continue;
    const heading = isPanelHeading(o.text);
    if (heading && dy >= 1.5 * h) continue;
    if (!heading && mayBePartOfName(o.text)) return 'split';
    found = 'beside';
  }
  return found;
}

/** A name that wraps onto the next line: "(2 hours after meal)" under "Glucose, Post Prandial". */
const isNameWrap = (i: TextItem, row: Structure): boolean => /^[(a-z]/.test(i.text) && Math.abs(i.x - row.items[0]!.x) <= 3;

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
  const isName = (text: string): boolean => /[a-z]{2}/i.test(text) && !onlyBandWords(text);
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
function holdUnderUnknown(raws: RawRow[], plain: readonly { y: number; seg: number | null; items: TextItem[] }[], wrapped: ReadonlySet<TextItem>, page: PositionedText, state: PageState, patient: readonly string[]): void {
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
  const known = (l: (typeof lines)[number], index: number): boolean => footer(l.text) || isColumnLine(l.text) || isKnownSampleLine(l.text, (p) => footer(p) || (l.y < first && block(p))) || isSignature(l.text) || isIgnoredPhrase(l.text) || isOrdinaryLine(l.text) || isMethodLine(l.text)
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
  if (state.unknown) for (const r of raws) r.held = true;
  for (const [index, line] of lines.entries()) {
    const { items, text } = line;
    if (known(line, index) || inCells(line, index)) continue;
    const trailing = !raws.some((r) => rowTop(r) > line.y) && !foot(line.y);
    if (isKnownHeading(text)) {
      // a test's name alone below the last row may be the first half of a name on the next page
      if (trailing && !isExplainedHeading(text)) state.held = true;
      continue;
    }
    const above = raws.filter((r) => r.lastY <= line.y + 1 && (line.seg === null || r.seg === line.seg)).sort((a, b) => b.lastY - a.lastY)[0];
    if (above !== undefined) {
      const near = line.y - above.lastY <= RANGE_NEXT_LINE && otherSpecimens(text).length === 0;
      if (near && (isKnownBand(text) || items.every(finishes) || (RE_NAME_NOTE.test(text) && isPlainNote(text)) || (above.s.rangeX !== null && items.every((i) => i.x >= above.s.rangeX! - 3) && isPlainNote(text)))) continue;
    }
    const under = raws.filter((r) => rowTop(r) > line.y && (line.seg === null || r.seg === line.seg));
    for (const r of under) r.held = true;
    if (under.length === 0 && trailing && read(line, index)) state.held = true;
  }
}

/** The rows of a page and the state the next page continues from; null when the page cannot be read (not an object, items not a list, a bad box). Never throws. */
export function readPage(page: unknown, carry?: PageState, /** The apps' read (values.ts) gives the patient's name, as `nameKey` words: every line above a row must then be known. */ knownContext: readonly string[] | null = null): { rows: ParsedRow[]; state: PageState; open: OpenRange[] } | null {
  try {
    if (!valid(page)) return null;
    const state: PageState = { title: carry?.title ?? null, panel: carry?.panel ?? null, reportNames: [...(carry?.reportNames ?? [])], sample: carry?.sample ?? null, held: carry?.held === true, unknown: carry?.unknown === true };
    const orphans: Orphan[] = [];
    // a sample named below the table (H-A): the rows above it with no sample stated for them are of that sample
    let bloodStated = false; let namedLater: string | null = null;
    // STORY-125: the last sample line of this page; one of an earlier page is not this page's word
    let sampleLine: string | null = null;
    // security N1: any line that is no result row and names another specimen, whatever its length or wording, holds every row of the page
    let otherNamed = false;
    let explained = false;
    const unstated: RawRow[] = [];
    const items = page.items.map((i) => ({ ...i, text: i.text.trim() })).filter((i) => i.text !== '');
    const { lines: cards, used } = cardLines(items);
    const lines = [...groupLines(items.filter((i) => !used.has(i))), ...cards].sort((a, b) => a.y - b.y);

    // header lines of the tables ("Test | Result | Unit | Reference Range"), to cut two-column pages apart
    const headers: HeaderLine[] = [];
    const isHeader = (l: Line): boolean => !l.virtual && l.items.some((i) => HEADER_TEST.test(i.text)) && l.items.some((i) => HEADER_RESULT.test(i.text));
    for (const l of lines) if (isHeader(l)) headers.push({ y: l.y, starts: l.items.filter((i) => HEADER_TEST.test(i.text)).map((i) => i.x).sort((a, b) => a - b) });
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
      // which specimen the rows are from. A sample line counts wherever it stands, in a line of any length; what it names lasts until a sample line names blood; no heading ends it, however specific
      const whole = line.items.map((i) => i.text).join(' ');
      const at = RE_SAMPLE_LINE.test(whole) ? 0 : whole.search(RE_SAMPLE_LABEL);
      if (at >= 0) {
        const said = whole.slice(at);
        if (otherSpecimens(said).length > 0 || RE_BLOOD.test(said)) sampleLine = said;
        if (otherSpecimens(said).length > 0) { state.sample = said; namedLater ??= said; }
        else if (RE_BLOOD.test(said)) { state.sample = null; bloodStated = true; }
      }
      const loose = segs.filter((seg, s) => seg.length > 0 && !structures[s]).map((seg) => seg.map((i) => i.text).join(' '));
      for (const text of structures.every((x) => x === null) ? [whole] : loose) {
        if (otherSpecimens(text).length > 0) { otherNamed = true; if (RE_SPECIMEN_WORD.test(text) && !RE_BLOOD.test(text)) { state.sample = text; sampleLine = text; } }
        if (RE_OLD_RESULTS.test(text)) state.held = true;
        if (text.length <= 60 && RE_EXPLAINING.test(text)) explained = true;
      }
      // what a line that is no row says about the rows below it: which specimen they are from, and whether they are old or control results
      if (structures.every((x) => x === null)) {
        const short = whole.length <= 60 && (!/[.]$/.test(whole) || whole.split(/\s+/).length <= 4) && !RE_PAGE_FOOTER.test(whole) && line.y <= page.height * 0.9;
        if (at < 0 && short && otherSpecimens(whole).length > 0) { state.sample = whole; sampleLine = whole; }
        // old and control results stay held to the end of the file: no heading ends them
        if (short && RE_PREVIOUS_OR_CONTROL.test(whole)) state.held = true;
      }
      if (!line.virtual) {
        if (structures.every((x) => x === null)) plain.push({ y: line.y, seg: null, items: line.items });
        else segs.forEach((seg, s) => { if (seg.length > 0 && !structures[s]) plain.push({ y: line.y, seg: s, items: seg }); });
      }
      segs.forEach((seg, s) => {
        if (seg.length === 0) return;
        const st = structures[s];
        if (st) {
          const panel = panels[s] ?? panels[0] ?? null;
          const section = [...new Set([state.title, panel].filter((x): x is string => !!x))].join(' ');
          const headings = [state.sample, state.title, panel].filter((x): x is string => !!x);
          const raw: RawRow = { cues: { panel, title: state.title, line: sampleLine, other: state.sample !== null }, s: st, section, panel, lastY: line.y, seg: s, headings, held: state.held || explained || line.odd === true, virtual: line.virtual };
          raws.push(raw); lastRow[s] = raw;
          if (state.sample === null && !bloodStated) unstated.push(raw);
          return;
        }
        // the first words of a line that is no row, in the name column, may be the rest of a name whatever follows them (H-B)
        if (seg.length !== 1) { if (!RE_SAMPLE_LINE.test(seg[0]!.text)) orphans.push({ text: seg[0]!.text, x: seg[0]!.x, y: line.y }); return; }
        const text = seg[0]!.text;
        const prev = lastRow[s] ?? null;
        if (prev && line.y - prev.lastY <= 13 && isNameWrap(seg[0]!, prev.s)) {
          wrapped.add(seg[0]!);
          prev.s.name = `${prev.s.name} ${text}`; prev.s.rects.push({ x: seg[0]!.x, y: seg[0]!.y, w: seg[0]!.w, h: seg[0]!.h }); prev.lastY = line.y;
          return;
        }
        if (!RE_SAMPLE_LINE.test(text)) orphans.push({ text, x: seg[0]!.x, y: line.y });
        if (text.length > 60 || /[.]$/.test(text) || RE_PAGE_FOOTER.test(text) || line.y > page.height * 0.9 || /[|]/.test(text)) return;
        // a section cue only from a real section header: all capitals, a line the table's column header ("Test | Result | ...") follows, or a panel name the dictionary lists. Any other short
        // line (a stray note such as "Urine sample collected separately") is not a header: it steers nothing, and a bare name under it is left for review.
        const caps = text === text.toUpperCase() && /[A-Z]/.test(text);
        if (!caps && !headers.some((h) => h.y > line.y + 1 && h.y - line.y <= 28) && !KNOWN_PANELS.has(nameKey(text))) return;
        if (caps) state.title = text;
        panels[s] = text;
        lastRow[s] = null;
      });
    }
    state.panel = panels[0] ?? null;
    if (namedLater !== null) for (const r of unstated) { r.headings.push(namedLater); r.cues.other = true; }

    for (const r of raws) {
      const column = (y: number): [number, number] => {
        const starts = startsFor(y);
        return starts.length >= 2 ? [r.seg === 0 ? -Infinity : starts[r.seg] ?? Infinity, starts[r.seg + 1] ?? Infinity] : [-Infinity, Infinity];
      };
      const words = r.s.ref_range_text;
      if (r.s.reversed || !hasLimits(words, r.s.ref_low, r.s.ref_high)) continue;
      const looksCut = rangeLooksCut(r, lines, column, isHeader);
      // where the next test's name settles that the line below is not ours, the words stand as they are; the bounds are still not read
      if (!looksCut && !((r.s.ref_low !== null || r.s.ref_high !== null) && nextLineGoesOn(r, lines, column, isHeader))) continue;
      r.s.ref_low = null;
      r.s.ref_high = null;
      r.rangeContinues = true;
      if (looksCut && words !== null && words.length <= MAX_RANGE_TEXT) r.s.ref_range_text = cut(words);
    }

    const names = [...state.reportNames, ...raws.map((r) => r.s.name)];
    // the gate (DOCUMENT_PIPELINE 6.6): a marker, or a unit with a printed range; a numeric marker also needs a unit or a range. A name the dictionary knows but cannot decide (a bare
    // "Glucose" with no section cue, "Neut" with no unit) is kept with marker_code null, so it reaches review and does not vanish.
    const gated = raws.map((r) => {
      const s = r.s;
      const beside = neighbour(r, orphans, headers, raws);
      const matched = matchMarker(s.name, { section: r.section, unit: s.unit_text, reportNames: names, headings: r.headings });
      const m = beside === 'split' && matched.marker_code !== null ? { marker_code: null, review: true, suggestion: null, reason: 'split_name' } : matched;
      const entry = m.marker_code ? entryOf(m.marker_code) : undefined;
      const undecided = m.marker_code === null && /^(?:no_context|context_conflict|ambiguous_name|unit_conflict|split_name)$/.test(m.reason);
      const kept = !(m.marker_code === null && !undecided && !(s.unit_text !== null && s.ref_range_text !== null))
        && !(entry && entry.value_type === 'numeric' && s.unit_text === null && s.ref_range_text === null && !s.unreadable);
      return { r, beside, m, entry, kept };
    });
    // STORY-117: a line that yields no value is a line like any other ("Day 1", "January 2025")
    const dropped = gated.filter((g) => !g.kept && !g.r.virtual).map((g) => ({ y: g.r.lastY, seg: g.r.seg, items: g.r.s.items }));
    if (knownContext !== null) holdUnderUnknown(gated.filter((g) => g.kept).map((g) => g.r), [...plain, ...dropped].sort((a, b) => a.y - b.y), wrapped, page, state, knownContext);
    const rows: ParsedRow[] = [];
    // the lowest result of each column, when its range has limits
    const foot = new Map<number, OpenRange | null>();
    for (const { r, beside, m, entry, kept } of gated) {
      if (!kept) continue;
      const s = r.s;
      const code = m.marker_code;
      // a range in another scale than the value: no bounds, so no High or Low comes from it; the printed words stay, and so does the laboratory's own letter
      const scaled = rangeScaleMismatch(code, s.unit_text, s.ref_range_text, s.ref_low, s.ref_high);
      const low = scaled ? null : s.ref_low; const high = scaled ? null : s.ref_high;
      let flag: 'H' | 'L' | null = null;
      if (s.flag === 'H' || s.flag === 'L') flag = s.flag;
      else if (s.flag === '*' && s.value !== null) flag = high !== null && s.value > high ? 'H' : low !== null && s.value < low ? 'L' : null;
      const key = nameKey(s.name);
      const misspelling = !!entry && entry.misspellings.some((x) => nameKey(x) === key) && !entry.synonyms.some((x) => nameKey(x) === key);
      const row: ParsedRow = {
        raw_text: s.items.map((i) => i.text).join(' '), raw_name: s.name, marker_code: code, value_text: s.value_text, value: s.value, qualifier: s.qualifier,
        unit_text: s.unit_text, ref_range_text: s.reversed ? null : s.ref_range_text, ref_low: low, ref_high: high, range_scale_mismatch: scaled, range_continues: r.rangeContinues === true, flag_printed: flag, value_unreadable: s.unreadable, range_reversed: s.reversed, page: page.page,
        bbox: toBox(s.rects, page), value_bbox: toBox(s.valueRects, page), panel: r.panel, cues: { ...r.cues, name: s.name },
        match: { reason: m.reason, review: m.review, misspelling, suggestion: m.suggestion },
        held: r.held || otherNamed || beside !== null || RE_HALF_NAME.test(s.name),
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

