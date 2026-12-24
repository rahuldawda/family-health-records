// S5-A4 (STORY-007, DOCUMENT_PIPELINE sections 4 and 13): which pages of a digital report may be removed. A page that holds a lab-value candidate is never removable; a page is removable only when two
// independent signals say so and no other kind says so too; with no thresholds set (null) nothing is removed by signals. Pure: the page text comes in as PositionedText, the two numbers the text layer
// cannot give (the share of the page covered by drawn shapes, the ink coverage of a scan) are measured by the adapter and passed in.
import { matchMarker } from './matching.ts';
import { parsePage, type PositionedText } from './parse.ts';
import raw from './thresholds.json' with { type: 'json' };
import { dictEntries, foldUnit } from './units.ts';

export interface RemovalThresholds {
  blankInkMax: number | null; blankTextItemsMax: number | null; graphAreaMin: number | null; graphTextItemsMax: number | null;
  minSignals: number | null; maxRemovedFraction: number | null; removalRateTarget: number | null;
  /** STORY-007: only a page proven blank is removable; the graph, summary, cover and disclaimer signals are switched off. The shipped file sets it. */
  blankOnly?: boolean;
}
const KEYS = ['blankInkMax', 'blankTextItemsMax', 'graphAreaMin', 'graphTextItemsMax', 'minSignals', 'maxRemovedFraction', 'removalRateTarget'] as const;
/** The `removal` block of thresholds.json as written: a missing block, or a value that is not a finite number of at least 0, reads as null (nothing is then removed by signals). */
export function parseRemovalThresholds(file: unknown): RemovalThresholds {
  const block = typeof file === 'object' && file !== null ? (file as { removal?: unknown }).removal : undefined;
  const b = typeof block === 'object' && block !== null && !Array.isArray(block) ? (block as Record<string, unknown>) : {};
  const out = {} as Record<(typeof KEYS)[number], number | null>;
  for (const k of KEYS) { const v = b[k]; out[k] = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null; }
  return b['blankOnly'] === true ? { ...out, blankOnly: true } : out;
}
export const removalThresholds: RemovalThresholds = parseRemovalThresholds(raw);

export type TextState = 'ok' | 'failed' | 'too_little';
export interface PageEvidence {
  page: number; textState: TextState; candidates: number; inkCoverage: number | null; textItems: number; graphicsAreaFraction: number | null;
  axisNumbersOnly: boolean; titleWords: string[]; headings: string[]; prose: boolean; letterheadOnly: boolean; boilerplate: boolean; isFirstPage: boolean;
  /** Whether the page paints an image; null when that cannot be told. Absent when the caller did not look (the apps always look before they remove). */
  pictures?: boolean | null;
  /** pdf/blank.ts proved that the page, as picked, shows nothing; absent when the caller did not look. */
  provablyBlank?: boolean;
  /** The text holds something that may be a result (`mayHoldResult`); absent only in a hand-made evidence. */
  possibleResult?: boolean;
}
export type PageKind = 'blank' | 'graph' | 'summary' | 'cover' | 'disclaimer' | 'values' | 'summary_with_values' | 'unknown';
export interface PageClass { page: number; kind: PageKind; signals: string[]; candidates: number }

// ---------- reading a page of text
const NUM = /^(?:<=|>=|[<>\u2264\u2265])?\d[\d,]*(?:\.\d+)?$/;
const RANGE = /(?<![\d-])\d+(?:\.\d+)?\s*(?:-|\u2013|\u2014|to)\s*\d+(?:\.\d+)?(?![\d-])|[<>\u2264\u2265]\s*\d/;
const FLAG = /^(?:H|L|HH|LL|High|Low)$/;
const UNIT_SHAPE = /^[\w.\u00b5\u03bc%*^]*\/[\w.\u00b5\u03bc^*]+$|^%$/;
const GRADED = /^(?:Nil|Trace|Absent|Present|Positive|Negative|Normal|\+{1,4}|\d\+)$/i;
const KNOWN_UNITS = new Set<string>();
for (const e of dictEntries) for (const u of e.accepted_units) if (u.unit !== '') KNOWN_UNITS.add(foldUnit(u.unit));
const isUnit = (t: string): boolean => KNOWN_UNITS.has(foldUnit(t)) || UNIT_SHAPE.test(t);
const bottom = (i: { y: number; h: number }): number => i.y + i.h;

/** Items grouped into lines (same baseline), each line as its items' texts left to right. */
function linesOf(page: PositionedText): string[][] {
  const items = (Array.isArray(page?.items) ? page.items : []).filter((i) => i && typeof i.text === 'string' && i.text.trim() !== '' && Number.isFinite(i.x) && Number.isFinite(i.y));
  const sorted = [...items].sort((a, b) => bottom(a) - bottom(b) || a.x - b.x);
  const lines: { y: number; items: typeof items }[] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(bottom(it) - last.y) <= 2.5) last.items.push(it); else lines.push({ y: bottom(it), items: [it] });
  }
  return lines.map((l) => l.items.sort((a, b) => a.x - b.x).map((i) => i.text.trim()));
}
const tokensOf = (cells: string[]): string[] => cells.flatMap((c) => c.split(/\s+/)).filter((t) => t !== '');

function isNameOfMarker(name: string): boolean {
  if (name.length < 2) return false;
  const m = matchMarker(name);
  return m.marker_code !== null || m.suggestion !== null || /^(?:no_context|context_conflict|ambiguous_name|unit_conflict)$/.test(m.reason);
}

/** Lines that look like a result: a number AND (a unit, a range, a printed H or L, or the name of a marker), or a marker name with a graded result ("Nil", "Trace", "1+"). Never fewer than the rows the parser
 *  reads (STORY-007 AC5): the parser knows shapes these lines do not ("12-14", ".5", "10-12 /hpf", a word result). */
export function candidatesOf(page: PositionedText): number {
  let n = 0;
  for (const cells of linesOf(page)) {
    const tokens = tokensOf(cells);
    const firstNumber = tokens.findIndex((t) => NUM.test(t));
    const graded = tokens.some((t, i) => i > 0 && GRADED.test(t));
    if (firstNumber < 0 && !graded) continue;
    const name = tokens.slice(0, firstNumber < 0 ? tokens.findIndex((t, i) => i > 0 && GRADED.test(t)) : firstNumber).join(' ');
    const named = name !== '' && (isNameOfMarker(name) || cells.slice(0, 1).some((c) => isNameOfMarker(c)));
    if (firstNumber < 0) { if (named) n++; continue; }
    const text = cells.join(' ');
    const unit = tokens.some((t, i) => i > firstNumber && (isUnit(t) || FLAG.test(t)));
    if (unit || RANGE.test(text) || named) n++;
  }
  return Math.max(n, parsePage(page).length);
}

const TITLE_WORDS = ['trend', 'graph', 'chart', 'histogram'] as const;
const HEADINGS: [string, RegExp][] = [['summary', /\bsummary\b/i], ['interpretation', /\binterpretation\b/i], ['comments', /\bcomments?\b/i], ['advice', /\badvice\b/i], ['key findings', /\bkey findings\b/i], ['end of report', /\bend of report\b/i]];
const BOILERPLATE = /\b(?:not liable|disclaimer|terms and conditions|must be interpreted|important information|for medico-?legal)\b/i;
const SHORT_LINE_TOKENS = 8; // a heading or a title is a short line
const SENTENCE_TOKENS = 6; // a sentence has at least this many words
const PROSE_LINES = 2; // prose is at least this many sentences
const LETTERHEAD_MAX_ITEMS = 10; // a cover page carries a handful of lines
const AXIS_NUMBERS_MIN = 3; // bare numbers that make an axis

// ---------- may the page hold a result at all (STORY-007 AC1, AC5): wider than a candidate on purpose. A wrong "yes" keeps a page; a wrong "no" loses it for good.
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
/** The only numbers that are not taken for a result: a page number, a full date, a labelled report or patient id that starts with letters, a labelled phone number. */
const NOT_A_RESULT: RegExp[] = [
  /\bpage\s*\d{1,3}\s*(?:of|\/)\s*\d{1,3}\b/gi,
  /\b(?:\d{1,2}[-/.]\d{1,2}[-/.](?:19|20)\d\d|(?:19|20)\d\d-\d\d-\d\d)\b/g,
  new RegExp(`\\b(?:\\d{1,2}[\\s-]${MONTH}[\\s,-]+|${MONTH}\\s+\\d{1,2},?\\s+)(?:19|20)\\d\\d\\b`, 'gi'),
  /\b(?:report|patient|lab|sample|registration|reg|bill)\s*(?:id|no\.?|number)\s*[:#]?\s*[A-Z]{1,6}[-/][A-Z0-9/-]*\d\b/gi,
  /\b(?:phone|telephone|tel|mobile)\b\s*(?:no\.?)?\s*[:.]?\s*\+?\d[\d\s()-]{5,}\d/gi,
];
const RESULT_WORD = /\b(?:positive|negative|(?:non[\s-]?)?reactive|detected|nil|trace|absent|present|moderate|few|many|occasional|turbid|cloudy|sensitive|resistant|isolated|growth|organism|impression|colou?r|appearance|blood\s+group|normal|abnormal|high|low|raised|elevated|reduced|deficient|borderline)\b|(?:^|\s)\+{1,4}(?:\s|$)/i;
/** Glyphs that did not come out as text, and writing other than Latin: the page cannot be read here. */
const UNREADABLE = /[\p{Co}\p{Cn}\ufffd]|(?![\t\n\r])\p{Cc}|(?![\p{Script=Latin}\u00b5\u03bc])\p{L}/u;
const WIDE_GAP = 2; // two pieces of text on one line this many text heights apart are two columns
const MARGIN = 0.08; // the share of the page taken as header and as footer

export function mayHoldResult(page: PositionedText): boolean {
  const items = (Array.isArray(page?.items) ? page.items : []).filter((i) => i && typeof i.text === 'string' && i.text.trim() !== '');
  if (items.some((i) => UNREADABLE.test(i.text))) return true;
  // a running header or footer has two ends too, so the columns are looked for between the page's margins (a number in a margin is still a number, below)
  const body = items.filter((i) => /[\p{L}\p{N}]/u.test(i.text) && bottom(i) > page.height * MARGIN && bottom(i) < page.height * (1 - MARGIN));
  const beside = body.some((a) => body.some((b) => Math.abs(bottom(a) - bottom(b)) <= 2.5 && b.x - (a.x + a.w) > WIDE_GAP * Math.max(a.h, b.h)));
  if (beside) return true;
  return linesOf(page).some((cells) => {
    let line = cells.join(' ');
    if (RESULT_WORD.test(line)) return true;
    for (const re of NOT_A_RESULT) line = line.replace(re, ' ');
    return /\p{N}/u.test(line);
  });
}

export function evidenceOf(o: { text: PositionedText; graphicsAreaFraction: number | null; inkCoverage: number | null; textState: TextState; pictures?: boolean | null; provablyBlank?: boolean }): PageEvidence {
  const lines = linesOf(o.text);
  const textItems = lines.reduce((n, l) => n + l.length, 0);
  const candidates = candidatesOf(o.text);
  const shortLines = lines.map((l) => ({ cells: l, tokens: tokensOf(l) })).filter((l) => l.tokens.length <= SHORT_LINE_TOKENS);
  const titleWords: string[] = TITLE_WORDS.filter((w) => shortLines.some((l) => new RegExp(`\\b${w}\\b`, 'i').test(l.cells.join(' '))));
  const headings = HEADINGS.filter(([, re]) => shortLines.some((l) => re.test(l.cells.join(' ')))).map(([k]) => k);
  const sentences = lines.filter((l) => { const t = tokensOf(l); return t.length >= SENTENCE_TOKENS && /[a-z]/.test(l.join(' ')) && t.filter((w) => /^[A-Za-z][A-Za-z'.,;:-]*$/.test(w)).length * 10 >= t.length * 7; }).length;
  const prose = sentences >= PROSE_LINES;
  const bare = lines.flat().filter((c) => NUM.test(c)).length;
  const axisNumbersOnly = candidates === 0 && bare >= AXIS_NUMBERS_MIN;
  const boilerplate = lines.some((l) => BOILERPLATE.test(l.join(' ')));
  return {
    page: o.text.page, textState: o.textState, candidates, inkCoverage: o.inkCoverage, textItems, graphicsAreaFraction: o.graphicsAreaFraction, axisNumbersOnly, titleWords, headings, prose,
    letterheadOnly: candidates === 0 && !prose && textItems > 0 && textItems <= LETTERHEAD_MAX_ITEMS, boilerplate, isFirstPage: o.text.page === 1,
    ...(o.pictures === undefined ? {} : { pictures: o.pictures }),
    ...(o.provablyBlank === undefined ? {} : { provablyBlank: o.provablyBlank }),
    possibleResult: mayHoldResult(o.text),
  };
}

// ---------- classification
/** Signals met for each removable kind; a signal that was not measured, or whose threshold is not set (null), is not met. */
function signalsFor(e: PageEvidence, cfg: RemovalThresholds): Record<'blank' | 'graph' | 'summary' | 'cover' | 'disclaimer', string[]> {
  const blank: string[] = []; const graph: string[] = [];
  if (e.inkCoverage !== null && cfg.blankInkMax !== null && e.inkCoverage < cfg.blankInkMax) blank.push('ink');
  if (cfg.blankTextItemsMax !== null && e.textItems <= cfg.blankTextItemsMax) blank.push('no_text');
  if (e.graphicsAreaFraction !== null && e.graphicsAreaFraction === 0) blank.push('no_graphics');
  if (e.graphicsAreaFraction !== null && cfg.graphAreaMin !== null && e.graphicsAreaFraction > cfg.graphAreaMin) graph.push('graphics_area');
  if (cfg.graphTextItemsMax !== null && e.textItems <= cfg.graphTextItemsMax) graph.push('few_text');
  if (e.axisNumbersOnly) graph.push('axis_numbers');
  if (e.titleWords.length > 0) graph.push('title_words');
  return {
    blank: blank.includes('ink') || blank.includes('no_text') ? blank : [],
    graph: graph.includes('graphics_area') ? graph : [],
    summary: e.headings.length > 0 ? ['heading', ...(e.prose ? ['prose'] : [])] : [],
    cover: e.letterheadOnly ? [...(e.isFirstPage ? ['first_page'] : []), 'letterhead'] : [],
    disclaimer: e.boilerplate ? ['boilerplate', ...(e.prose ? ['prose'] : [])] : [],
  };
}

/** Which removable kind wins when several qualify for one page. */
const REMOVABLE_ORDER = ['blank', 'cover', 'graph', 'summary', 'disclaimer'] as const;

export function classifyPages(evidence: readonly PageEvidence[], cfg: RemovalThresholds): PageClass[] {
  return evidence.map((e): PageClass => {
    const keep = (kind: PageKind, signals: string[] = []): PageClass => ({ page: e.page, kind, signals, candidates: e.candidates });
    if (e.textState !== 'ok') return keep('unknown'); // absence cannot be proved from text that failed or was too little
    if (e.candidates > 0) return keep(e.headings.length > 0 ? 'summary_with_values' : 'values'); // the hard rule, which needs no threshold
    // a picture may be a scanned page of results: its text cannot say what is in it, so the page is kept, whatever the thresholds
    if (e.pictures !== undefined && e.pictures !== false) return keep('unknown');
    if (e.possibleResult === true) return keep('unknown'); // any number or result word that is not a date, a page number, an id or a phone number
    if (cfg.minSignals === null) return keep('unknown');
    // the shipped rule: every one of these, or the page stays (a measurement that is missing keeps it)
    if (cfg.blankOnly) return e.provablyBlank === true && e.textItems === 0 && e.graphicsAreaFraction === 0 && e.pictures === false ? keep('blank', ['nothing_in_page', 'no_text']) : keep('unknown');
    const s = signalsFor(e, cfg);
    const qualifying = (Object.keys(s) as (keyof typeof s)[]).filter((k) => s[k].length >= cfg.minSignals!);
    if (qualifying.length === 0) return keep('unknown');
    // two or more removable kinds qualify (a cover that is also nearly blank): the page is removable either way, so it gets the first of them in this order. A page that could hold lab values never gets here (candidates above).
    const kind = REMOVABLE_ORDER.find((k) => qualifying.includes(k))!;
    return keep(kind, s[kind]);
  });
}
