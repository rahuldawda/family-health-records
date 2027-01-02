// S5-A12 (STORY-108): from the pages of a report to the rows of `lab_values`. Pure: nothing is logged (a line here could carry a name or a value) and nothing is kept.
// The database limits each column; a field is never cut to fit (only the source line `raw_text`, which is context): a row that does not fit is left out and counted, so the person is told.
import { parseDocumentYielding, type ExtractedValue } from './extract.ts';
import { nameKey } from './matching.ts';
import { namesAnotherMaterial, namesAnotherSample } from './known-context.ts';
import { namesThatHold, twoDatesOfOneKind } from './metadata.ts';
import { certainPages } from './certain-file.ts';
import type { Thresholds } from './route.ts';
import type { DocumentMetadata } from './text-source.ts';
import type { PositionedText } from './parse.ts';
import { waitReasonOf, type FileHold } from './wait-reason.ts';
import { withoutUnseen } from './unseen.ts';

/** How `document_pages.text_source` says how a page was read. */
export type PageTextSource = 'text_layer' | 'embedded_ocr';

/** What the reader of a stored PDF gives the job: each page with its text in place and, when known, its images; and the Producer and Creator of the file as picked. */
export interface PageLayouts { pages: PositionedText[]; metadata?: DocumentMetadata }

export interface ReadResult {
  values: ExtractedValue[];
  /** One entry per page: a page is `text_layer` only when it is shown to be born-digital (text-source.ts). */
  sources: PageTextSource[];
  /** Pages with nothing the app could read: the parser could not, or a scanned page (an image and no text) inside a digital file. */
  unreadPages: number;
}

/** The same value, waiting for a person, with what the file says about it (the first thing said stays). */
export const waits = (v: ExtractedValue, why: FileHold): ExtractedValue => ({ ...v, file_hold: v.file_hold ?? why, verification_status: 'pending', chart_eligible: false, review: true });

/** The text of a page as lines, for the patient's name: items on one baseline, left to right. */
const linesText = (p: PositionedText): string => {
  const sorted = [...p.items].sort((a, b) => a.y + a.h - (b.y + b.h) || a.x - b.x);
  const lines: { y: number; items: typeof sorted }[] = [];
  for (const i of sorted) { const last = lines[lines.length - 1]; if (last && Math.abs(i.y + i.h - last.y) <= 2.5) last.items.push(i); else lines.push({ y: i.y + i.h, items: [i] }); }
  // the next column starts a new line, so a name never runs into it: at its label, or at a wide gap once the line already has a label with its value (or a titled name)
  return lines.map((l) => {
    let out = ''; let segment = ''; let end = 0;
    for (const i of l.items.sort((a, b) => a.x - b.x)) {
      const complete = /:\s*[^\s:-]/u.test(segment) || /^\s*(?:mr|mrs|ms|miss|master|baby|shri|smt|sri|shrimati|kumari|mx)\b.*\p{L}{2}/iu.test(segment);
      // a cell that opens with the colon is the value of the label before it (": 03/Feb/2026 10:15")
      const breaks = segment !== '' && (/\p{L}[^:]*:/u.test(i.text) || (complete && i.x - end > 3 * i.h)) && !/^\s*:/.test(i.text);
      out += out === '' ? i.text : `${breaks ? '\n' : ' '}${i.text}`;
      segment = breaks || segment === '' ? i.text : `${segment} ${i.text}`;
      end = i.x + i.w;
    }
    return out;
  }).join('\n');
};

/** STORY-117: the words of the one patient name the file holds, so that a line of the patient's block can be told from a heading. */
const patientWords = (pages: PositionedText[]): string[] => { const names = namesThatHold(pages.map(linesText)); return names.length === 1 ? nameKey(names[0]!).split(' ') : []; };

/** What only the whole file shows (security M-A, M-B): two patients hold everything; one test printed with two different values holds each of them. */
function heldByTheFile(values: ExtractedValue[], pages: PositionedText[], unreadPages: number): ExtractedValue[] {
  const texts = pages.map(linesText);
  // STORY-117: a sample named anywhere in the file that is not read as blood, serum or plasma (a line, or one of its cells)
  const said = [...texts.flatMap((t) => t.split('\n')), ...pages.flatMap((p) => p.items.map((i) => i.text))];
  const all: FileHold | null = namesThatHold(texts).length > 1 ? 'two_people' : twoDatesOfOneKind(texts, false) ? 'two_dates' : null;
  if (all) return values.map((v) => waits(v, all));
  // a result whose own page or heading says blood, with no other sample named there, is not of the sample another page names (STORY-124); every other one may be
  const another: FileHold | null = twoDatesOfOneKind(texts) ? 'two_dates' : namesAnotherSample(said) || namesAnotherMaterial(texts.flatMap((t) => t.split('\n'))) ? 'other_sample' : null;
  // whose and of which day, for the file and then for each page (certain-file.ts)
  const sheets = pages.map((p, i) => ({ page: p.page, text: texts[i]!, rows: values.filter((v) => v.page === p.page && v.marker_code !== null).map((v) => v.raw_text), pictures: p.images === undefined || p.images.length > 0 }));
  const certain = certainPages(sheets, unreadPages), own = certainPages(sheets, unreadPages, true);
  values = values.map((v) => (v.own_context === undefined && another ? waits(v, another) : (v.own_context !== undefined ? own : certain).has(v.page) ? v : waits(v, 'page_not_certain')));
  const seen = new Map<string, Set<string>>();
  for (const v of values) if (v.marker_code) (seen.get(v.marker_code) ?? seen.set(v.marker_code, new Set()).get(v.marker_code)!).add(`${v.value_normalised ?? v.value_original} ${v.unit_normalised ?? v.unit_original ?? ''}`);
  return values.map((v) => (v.marker_code && seen.get(v.marker_code)!.size > 1 ? waits(v, 'two_values') : v));
}

/** The values of the pages of the stored copy, so `page` is the stored page number (STORY-015 AC5). Null when no page could be read. */
export async function readLayouts(layouts: PageLayouts, thresholds?: Thresholds): Promise<ReadResult | null> {
  const { pages, metadata } = layouts;
  if (pages.length === 0) return null;
  const parsed = await parseDocumentYielding(pages, { source: 'digital', metadata, thresholds, knownContext: patientWords(pages) });
  if (parsed.unreadable.length >= pages.length) return null;
  const sources = parsed.sources.map((s): PageTextSource => (s === 'digital' ? 'text_layer' : 'embedded_ocr'));
  const scanned = pages.filter((p) => !parsed.unreadable.includes(p.page) && p.items.every((i) => i.text.trim() === '') && (p.images === undefined || p.images.length > 0)).length;
  const unreadPages = parsed.unreadable.length + scanned;
  return { values: heldByTheFile(parsed.values, pages, unreadPages), sources, unreadPages };
}

export interface ValueRow {
  document_id: string; profile_id: string; page_no: number; bbox: number[]; raw_text: string; marker_code: string | null; value_original: string; unit_original: string | null;
  value_normalised: number | null; unit_normalised: string | null; ref_range_text: string | null; ref_low: number | null; ref_high: number | null; flag: 'H' | 'L' | null;
  confidence: number; origin: 'parser'; verification_status: 'auto_accepted' | 'pending'; taken_on: string | null;
  /** STORY-125, ADR-014 part 2: the test's name and the heading above the row, as printed, and why the value waits (wait-reason.ts). Null: not known, or too long to keep whole. */
  printed_name: string | null; printed_heading: string | null; wait_reason: string | null;
  /** ADR-014 part 5: the sample the paper names for the row (sample.ts). Null: not known. */ printed_sample: string | null;
}

/** The hourly limit of value inserts for one account (migration 20261220185000): more rows than this in one report can never be stored in one write. */
export const MAX_VALUES_PER_DOCUMENT = 5000;
const fits = (s: string | null, max: number): boolean => s === null || s.length <= max;
/** What the database takes for a number (security L-b; the same bounds as its update guard): finite, below 1e15, at most six decimals. */
const finite = (n: number | null): number | null => (n !== null && Number.isFinite(n) && Math.abs(n) < 1e15 ? Math.round(n * 1e6) / 1e6 : null);
/** The control and direction characters the database refuses; printed text is kept, these become a space. */
// eslint-disable-next-line no-control-regex -- matching control characters is the point of this line
const text = <T extends string | null>(s: T): T => (s === null ? s : (s.replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]+/g, ' ').trim() as T));
/** A printed text that is kept whole or not at all. */
const whole = (s: string | null | undefined): string | null => { const t = text(s == null ? null : withoutUnseen(s)); return t !== null && t !== '' && [...t].length <= 200 ? t : null; };
const inUnit = (n: number): number => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

export function valueRows(values: readonly ExtractedValue[], doc: { documentId: string; profileId: string; takenOn: string | null }): { rows: ValueRow[]; leftOut: number } {
  const rows: ValueRow[] = []; let leftOut = 0;
  for (const v of values) {
    if (!(v.page >= 1 && v.page <= 1000) || !fits(v.marker_code, 100) || !fits(v.value_original, 100) || !fits(v.unit_original, 50) || !fits(v.unit_normalised, 50) || !fits(v.ref_range_text, 200)) { leftOut++; continue; }
    rows.push({
      document_id: doc.documentId, profile_id: doc.profileId, page_no: v.page, bbox: v.bbox.map(inUnit), raw_text: text(v.raw_text).slice(0, 1000), marker_code: v.marker_code, value_original: text(v.value_original), unit_original: text(v.unit_original),
      value_normalised: finite(v.value_normalised), unit_normalised: text(v.unit_normalised), ref_range_text: text(v.ref_range_text), ref_low: finite(v.ref_low), ref_high: finite(v.ref_high), flag: v.flag,
      confidence: inUnit(v.confidence), origin: 'parser', verification_status: v.verification_status, taken_on: doc.takenOn,
      printed_name: whole(v.raw_name), printed_heading: whole(v.unknown_heading ?? v.panel), wait_reason: waitReasonOf(v), printed_sample: v.printed_sample ?? null,
    });
  }
  return { rows, leftOut };
}
