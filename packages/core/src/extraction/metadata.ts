// S5-A8 (STORY-011): suggested report date, patient name, lab, doctor and person. On the device only, pure, no I/O: no network, storage, logger or console import. A name never goes in a log or an error,
// and nothing here throws on odd text (a failure gives an empty suggestion). Precision before recall: an empty field costs a typed word, a wrong one is accepted by a hurried user.
// Date rule (A-Q12, working interpretation pending clinical): the collection (sample) date when present, otherwise the reporting date; a printing date alone gives no date.
import data from './suggest-data.json' with { type: 'json' };
import limits from './suggest-thresholds.json' with { type: 'json' };
import { MAX_PAGE_TEXT } from './page-limit.ts';
import { suggestDocumentType } from './doc-type.ts';
import { failed } from './suggest-failure.ts';
import type { TypeSuggestion } from './doc-type.ts';
import type { PositionedText } from './parse.ts';

/** A profile the user may add for (the UP-2 list). */
export interface PersonProfile { id: string; name: string }
export interface PersonMatch { profileId: string | null; unique: boolean }
export interface MetadataSuggestion {
  /** 'YYYY-MM-DD' (never a Date) or null; a future date is null */
  date: string | null; patientName: string; lab: string; doctor: string;
  /** the one allowed profile whose name is on the report; null when none or more than one */
  personId: string | null; personUnique: boolean;
}
export interface UploadSuggestions { type: TypeSuggestion; metadata: MetadataSuggestion }

const EMPTY: MetadataSuggestion = { date: null, patientName: '', lab: '', doctor: '', personId: null, personUnique: false };
const MAX_FIELD = 200;
const MIN_YEAR = 1900;

// ---------- text of a page
/** The text of one page without grouping: its items joined by a space (linear). What a page that is over a limit gets, so it is still searched and the character cap of the upload still sees its length. */
const plainText = (p: PositionedText): string => p.items.map((i) => (typeof i.text === 'string' ? i.text : '')).join(' ').replace(/\s+/g, ' ').trim();
const nowMs = (): number => Date.now();

/** One page as lines: items grouped by their vertical centre, left to right, whitespace collapsed. n log n: the items are sorted by centre, so an item can only join a line whose seed lies just above it. */
function linesOf(p: PositionedText, over: () => boolean): string {
  let chars = 0; for (const i of p.items) chars += typeof i.text === 'string' ? i.text.length : 0;
  if (p.items.length > limits.maxItemsPerPage || chars > MAX_PAGE_TEXT) { failed(); return plainText(p); }
  const items = p.items.filter((i) => typeof i.text === 'string' && i.text.trim() !== '').map((i) => ({ t: i.text, x: i.x, c: i.y + i.h / 2, h: i.h })).sort((a, b) => a.c - b.c || a.x - b.x);
  const lines: { c: number; h: number; items: { t: string; x: number }[] }[] = [];
  let maxH = 0; let n = 0;
  for (const it of items) {
    if ((++n & 1023) === 0 && over()) { failed(); return plainText(p); }
    // the first line (in the order they were made) whose seed is within 0.4 of the smaller height; the items arrive in order of centre, so only the lines made lately can be that close
    let found = -1;
    for (let k = lines.length - 1; k >= 0; k--) {
      const l = lines[k]!;
      if (it.c - l.c > 0.4 * maxH) break;
      if (Math.abs(l.c - it.c) <= 0.4 * Math.min(l.h, it.h || l.h)) found = k;
    }
    if (found >= 0) lines[found]!.items.push({ t: it.t, x: it.x }); else { lines.push({ c: it.c, h: it.h, items: [{ t: it.t, x: it.x }] }); if (it.h > maxH) maxH = it.h; }
  }
  return lines.sort((a, b) => a.c - b.c).map((l) => l.items.sort((a, b) => a.x - b.x).map((i) => i.t).join(' ').replace(/\s+/g, ' ').trim()).join('\n');
}
/** The text of each page as lines. The one function the web (PDF.js) and Android (PDFium) items go through. Bounded: a page with more than maxItemsPerPage items, or work past budgetMs in all, gives that page as plain joined text. */
export function pageTextsOf(pages: PositionedText[]): string[] {
  const end = nowMs() + limits.budgetMs;
  return pages.map((p) => linesOf(p, () => nowMs() > end));
}
/** The same, handing the event loop back between pages so the screen stays alive. */
export async function pageTextsOfYielding(pages: PositionedText[]): Promise<string[]> {
  const out: string[] = [];
  for (const p of pages) { const end = nowMs() + limits.budgetMs; out.push(linesOf(p, () => nowMs() > end)); await new Promise<void>((r) => setTimeout(r, 0)); }
  return out;
}

// ---------- dates
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const monthOf = (s: string): number | null => MONTHS[s.slice(0, 3).toLowerCase()] ?? null;
const MONTH_WORD = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const SEP = String.raw`[\/\-.]`;
const DATE_RES: { re: RegExp; read: (m: RegExpExecArray) => [number, number, number] | null }[] = [
  { re: new RegExp(String.raw`(?<![\d\/\-.])(\d{4})(${SEP})(\d{1,2})\2(\d{1,2})(?![\d\/\-.]*\d)`, 'g'), read: (m) => [+m[1]!, +m[3]!, +m[4]!] },
  { re: new RegExp(String.raw`(?<![\d\/\-.])(\d{1,2})(${SEP})(\d{1,2})\2(\d{4})(?![\d]|[\/\-.]\d)`, 'g'), read: (m) => [+m[4]!, +m[3]!, +m[1]!] },
  { re: new RegExp(String.raw`(?<![\d\/\-.A-Za-z])(\d{1,2})(?:st|nd|rd|th)?[\s\-\/.,]*(${MONTH_WORD})\b\.?[\s\-\/.,]*(\d{4})(?!\d)`, 'gi'), read: (m) => { const mo = monthOf(m[2]!); return mo === null ? null : [+m[3]!, mo, +m[1]!]; } },
  { re: new RegExp(String.raw`(?<![A-Za-z])(${MONTH_WORD})\b\.?[\s\-\/.]*(\d{1,2})(?:st|nd|rd|th)?,?[\s\-\/.]*(\d{4})(?!\d)`, 'gi'), read: (m) => { const mo = monthOf(m[1]!); return mo === null ? null : [+m[3]!, mo, +m[2]!]; } },
];
const leap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number, m: number): number => (m === 2 ? (leap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
const iso = (y: number, m: number, d: number): string => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** A real calendar date or null: no rollover (31 Feb is not 3 Mar). Integer arithmetic only, so a time zone cannot shift the day. */
function valid(y: number, m: number, d: number): string | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) || y < MIN_YEAR || y > 9999 || m < 1 || m > 12 || d < 1 || d > daysIn(y, m)) return null;
  return iso(y, m, d);
}
interface Found { at: number; end: number; date: string | null }
function findDates(line: string): Found[] {
  const out: Found[] = [];
  for (const { re, read } of DATE_RES) {
    re.lastIndex = 0;
    for (let m = re.exec(line); m !== null; m = re.exec(line)) {
      const r = read(m);
      out.push({ at: m.index, end: m.index + m[0].length, date: r === null ? null : valid(r[0], r[1], r[2]) });
    }
  }
  // a numeric match inside a longer one (2019-03-05 also holds 03-05...) is dropped: keep the earliest, longest
  out.sort((a, b) => a.at - b.at || b.end - a.end);
  const kept: Found[] = [];
  for (const f of out) if (kept.every((k) => f.at >= k.end)) kept.push(f);
  return kept;
}
/** The first date in the text as 'YYYY-MM-DD' (day-first for numbers: 05/03/2019 is 5 March), or null when there is none or it does not exist (13/13/2019, 31/02/2019). */
export function parseDate(text: string): string | null {
  try { const f = findDates(String(text).normalize('NFKC'))[0]; return f?.date ?? null; } catch { return null; }
}
const localToday = (): string => { const n = new Date(); return iso(n.getFullYear(), n.getMonth() + 1, n.getDate()); };

type Tier = 'collection' | 'reporting' | 'printing' | 'ignore';
const labelRe = (labels: string[]): RegExp => new RegExp(`(?:^|[^a-z0-9])(?:${[...labels].sort((a, b) => b.length - a.length).map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|')})\\s*[:\\-]?\\s*$`);
const bareRe = new RegExp(`(?:^|\\|)\\s*(?:${data.dateLabels.bare.join('|')})\\s*[:\\-]?\\s*$`);
const TIER_RES: [Tier, RegExp][] = [['ignore', labelRe(data.dateLabels.ignore)], ['printing', labelRe(data.dateLabels.printing)], ['collection', labelRe(data.dateLabels.collection)], ['reporting', labelRe(data.dateLabels.reporting)], ['reporting', bareRe]];
/** The tier of the date at `at` from the words just before it on its line (after the previous date). Printing is tested first so "Date Printed" is never taken for "Date". */
function tierOf(line: string, from: number, at: number): Tier | null {
  const before = line.slice(from, at).toLowerCase();
  for (const [tier, re] of TIER_RES) if (re.test(before)) return tier;
  return null;
}

/** Collection date first, else reporting date; a printing date alone gives null; an unlabelled date gives null; a date after today gives null. `today` ('YYYY-MM-DD') is for tests. */
export function suggestReportDate(pageTexts: string[], today: string = localToday()): string | null {
  try {
    const best: Record<'collection' | 'reporting', string | null> = { collection: null, reporting: null };
    for (const page of pageTexts) {
      for (const line of String(page).split('\n')) {
        // each line is cut to the cap before it is read
        const text = line.slice(0, limits.maxLineChars).normalize('NFKC');
        let from = 0;
        for (const f of findDates(text)) {
          const tier = tierOf(text, from, f.at);
          from = f.end;
          if (f.date === null || tier === null || tier === 'printing' || tier === 'ignore' || f.date > today) continue;
          best[tier] ??= f.date;
        }
      }
    }
    return best.collection ?? best.reporting;
  } catch { return null; }
}

// ---------- names, lab, doctor
const HIDDEN = /[\p{Cc}\p{Cf}\u2028\u2029]/gu;
const clean = (s: string): string => {
  let t = s.normalize('NFC').replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim();
  if (t.length > MAX_FIELD) { t = t.slice(0, MAX_FIELD); const last = t.charCodeAt(t.length - 1); if (last >= 0xd800 && last <= 0xdbff) t = t.slice(0, -1); t = t.trim(); } // never half of a surrogate pair
  return t;
};
const STOP = new Set(data.stopWords);
const TITLES = new Set(data.titles);
const tokenOf = (w: string): string => w.toLowerCase().replace(/\.+$/, '');
const NAME_TOKEN = /^[\p{L}][\p{L}'.-]*$/u;
const labelPattern = (labels: string[]): RegExp => new RegExp(`(?<![\\p{L}\\d])(?:${[...labels].sort((a, b) => b.length - a.length).map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|')})\\s*[:\\-]\\s*`, 'giu');
const PATIENT_RE = labelPattern(data.patientLabels);
const DOCTOR_GROUPS = data.doctorLabels.map(labelPattern);

/** The words after a label up to the first stop word, a word with a colon, a digit, or `max` words; titles (Mr, Dr...) are dropped unless `keepTitle`. */
function nameAfter(line: string, start: number, max: number, keepTitle: boolean): string {
  const words = line.slice(start, start + limits.nameWindowChars).split(' '); // a window, not the rest of the line: at most `max` words are read
  const kept: string[] = [];
  for (const w of words) {
    if (w === '') continue;
    if (w.endsWith(':') || /\d/.test(w) || !NAME_TOKEN.test(w)) break;
    const tk = tokenOf(w);
    if (TITLES.has(tk)) { if (keepTitle) kept.push(w); continue; }
    if (STOP.has(tk)) break;
    kept.push(w);
    if (kept.length >= max) break;
  }
  return kept.join(' ');
}
const lineIter = function* (pageTexts: string[]): Generator<string> { for (const p of pageTexts) for (const l of String(p).replace(/\n[ \t]+(?=\S)/g, ' ').replace(/[\u2028\u2029]/g, '\n').split('\n')) { const t = l.slice(0, limits.maxLineChars).replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim(); if (t !== '') yield t; } };

const RE_OTHER_NAME_LABEL = /(?:^\s*name|\bpt\.?\s*name)\s*[:-]\s*/giu;
/** Other ways a report labels its patient (security N2). "Client Name" is often a clinic, and a bare "Name" can head a column, so both skip organisation and table words. */
const RE_POSSESSIVE_LABEL = /\bpatient['\u2019]s\s+name\s*[:-]?\s*/giu;
const RE_CLIENT_LABEL = /\bclient\s+name\s*[:-]?\s*/giu;
const RE_BARE_NAME = /^\s*name\s+(?!of\b)/giu;
// holds only (security, 23 Dec 2026): a label that says "name" without a colon after it, and "Asha Rao (45Y/F)" with no label at all
const RE_NAME_LABEL_OPEN = /(?<![\p{L}\d])(?:patient\s+name|pt\.?\s*name|name\s+of\s+(?:the\s+)?patient)(?![\p{L}])\s*[:-]?\s*/giu;
const RE_AGE_SEX_LINE = /^\s*(?:name\s*[:-]?\s*)?(?=\p{L}[\p{L}'. ]{1,60}?\s*[(,]\s*(?:\d{1,3}\s*(?:y|yrs?|years?)?\s*\/\s*(?:m|f|male|female)\b|(?:m|f|male|female)\s*\/\s*\d{1,3}\s*(?:y|yrs?|years?)?\b))/giu;
const NOT_A_COLUMN = new Set(['result', 'results', 'unit', 'units', 'value', 'test', 'tests', 'reference', 'range', 'investigation', 'parameter']);
/** "Mr. Asha Rao" with no label. A doctor's title is not one of them. */
const RE_TITLED_LINE = /^\s*(?=(?:mr|mrs|ms|miss|master|baby|shri|smt|sri|shrimati|kumari|mx)\b\.?\s)/giu;
const NOT_A_PERSON = new Set([...data.orgWords, 'check', 'checkup', 'profile', 'package']);
function namesAfter(pageTexts: string[], labels: RegExp[]): string[] {
  const found = new Map<string, string>();
  for (const line of lineIter(pageTexts)) {
    for (const re of labels) for (const m of line.matchAll(re)) {
      // the age-and-sex form ends the name at its bracket or comma
      const name = re === RE_AGE_SEX_LINE ? nameAfter(line.slice(0, line.slice(m.index + m[0].length).search(/[(,]/) + m.index + m[0].length), m.index + m[0].length, 6, false) : nameAfter(line, m.index + m[0].length, 6, false);
      if (name.length < 2 || !/\p{L}{2}/u.test(name.replace(/\b\p{L}\b/gu, ''))) continue;
      const words = name.split(' ').map(tokenOf);
      if ((re === RE_TITLED_LINE || re === RE_CLIENT_LABEL || re === RE_BARE_NAME || re === RE_NAME_LABEL_OPEN || re === RE_AGE_SEX_LINE) && words.some((w) => NOT_A_PERSON.has(w) || NOT_A_COLUMN.has(w))) continue; // "Master Health Check" is no child
      const key = [...words].sort().join(' ');
      if (!found.has(key)) found.set(key, clean(name));
    }
  }
  return [...found.values()];
}
/** The patients the report names, each once, as first printed. Case, word order and titles do not make another patient; any other difference does. */
export const patientNames = (pageTexts: string[]): string[] => namesAfter(pageTexts, [PATIENT_RE]);
/** Whom the file could be about, read more widely than the suggestion reads it (security M-A): also "Name:" at the start of a line, "Pt. Name:", and a line that starts with a title.
 *  Only ever a reason to wait. */
export const namesThatHold = (pageTexts: string[]): string[] => namesAfter(pageTexts, [PATIENT_RE, RE_OTHER_NAME_LABEL, RE_TITLED_LINE, RE_POSSESSIVE_LABEL, RE_CLIENT_LABEL, RE_BARE_NAME, RE_NAME_LABEL_OPEN, RE_AGE_SEX_LINE]);
const DATE_LABEL = /\b(?:(collect|report|regist|receiv|sampl)\w*(?:\s+(?:on|date|of))*|date of (report)|^(date))(?:\s*[:-]\s*|\s+(?=\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*\d))/giu;
/** Whether the file carries two different dates under one label (collected, reported, registered, received, or a bare "Date"): results of two days in one file (security N3). Only a reason to wait.
 *  `labDays` false leaves out the days of the laboratory (received, reported): one collection can be received and reported on more than one day (STORY-124; certain-file.ts asks for the one collection day). */
export function twoDatesOfOneKind(pageTexts: string[], labDays = true): boolean {
  const seen = new Map<string, string>();
  for (const line of lineIter(pageTexts)) {
    for (const m of line.matchAll(DATE_LABEL)) {
      const kind = (m[1] ?? m[2] ?? m[3])!.toLowerCase();
      if (!labDays && /^re(?:port|ceiv)/.test(kind)) continue;
      const date = parseDate(line.slice(m.index + m[0].length, m.index + m[0].length + 30));
      if (date === null) continue;
      if (seen.has(kind) && seen.get(kind) !== date) return true;
      seen.set(kind, date);
    }
  }
  return false;
}
/** The one patient named; empty when none, or when the file names two (security M-A: nobody is suggested). */
function findPatient(pageTexts: string[]): string {
  const names = patientNames(pageTexts);
  return names.length === 1 && namesThatHold(pageTexts).length === 1 ? names[0]! : '';
}
function findDoctor(pageTexts: string[]): string {
  for (const re of DOCTOR_GROUPS) {
    for (const line of lineIter(pageTexts)) {
      re.lastIndex = 0;
      for (let m = re.exec(line); m !== null; m = re.exec(line)) {
        const rest = line.slice(m.index + m[0].length, m.index + m[0].length + limits.nameWindowChars);
        if (data.noDoctor.includes(rest.trim().toLowerCase())) continue;
        const name = nameAfter(line, m.index + m[0].length, 5, true);
        if (name !== '' && !data.noDoctor.includes(name.toLowerCase()) && /\p{L}{2}/u.test(name.replace(/^(?:dr|prof)\.?\s*/i, ''))) return clean(name);
      }
    }
  }
  return '';
}
const ORG = new Set(data.orgWords);
const NOT_ORG = new Set(data.notOrgWords);
const words = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean);
/** The first line near the top of the first page that names an organisation: it holds an org word, no colon, no digit, and no document-title word. */
function findLab(pageTexts: string[]): string {
  const first = pageTexts.find((p) => String(p).trim() !== '');
  if (first === undefined) return '';
  let n = 0;
  for (const line of lineIter([first])) {
    if (++n > 8) break;
    const w = words(line);
    if (line.length > 80 || line.includes(':') || /\d/.test(line) || w.length > 7) continue;
    if (w.some((x) => ORG.has(x)) && !w.some((x) => NOT_ORG.has(x)) && !/^dr\b/i.test(line)) return clean(line);
  }
  // page text that came as one long line (items joined by a space): the words before the first digit or colon
  const head = String(first).replace(/\n[ \t]+(?=\S)/g, ' ').split('\n').map((l) => l.replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim()).find((l) => l !== '') ?? '';
  const lead = head.split(/[\d:]/)[0]!.trim();
  const lw = words(lead);
  return lw.length > 0 && lw.length <= 7 && lw.some((x) => ORG.has(x)) && !lw.some((x) => NOT_ORG.has(x)) ? clean(lead) : '';
}

// ---------- person
const normName = (s: string): string[] => words(String(s).normalize('NFKC')).filter((w) => !TITLES.has(w));
/** The one allowed profile whose name is the name on the report (case, spacing, titles and word order ignored). `unique` is false when two or more match (then no profile is suggested).
 *  `allowedIds`, when given, filters the profiles BEFORE any name is compared. The result holds no name. */
export function matchPerson(reportName: string, profiles: readonly PersonProfile[], allowedIds?: readonly string[]): PersonMatch {
  try {
    const want = normName(reportName).sort().join(' ');
    if (want === '') return { profileId: null, unique: false };
    const pool = allowedIds === undefined ? profiles : profiles.filter((p) => allowedIds.includes(p.id));
    const hits = pool.filter((p) => normName(p.name).sort().join(' ') === want);
    return hits.length === 1 ? { profileId: hits[0]!.id, unique: true } : { profileId: null, unique: false };
  } catch { return { profileId: null, unique: false }; }
}

/** Date, patient name, lab and doctor from the page texts, and the one allowed profile named on the report. Nothing found gives empty strings and nulls. Never throws, never logs. */
export function suggestMetadata(pageTexts: string[], profiles: readonly PersonProfile[], allowedIds?: readonly string[], today?: string): MetadataSuggestion {
  try {
    const texts = pageTexts.map((p) => String(p));
    const patientName = findPatient(texts);
    const person = matchPerson(patientName, profiles, allowedIds);
    return { date: suggestReportDate(texts, today), patientName, lab: findLab(texts), doctor: findDoctor(texts), personId: person.profileId, personUnique: person.unique };
  } catch { failed(); return { ...EMPTY }; }
}

/** The one call for the upload screens: never throws; a failure gives type null and empty metadata, no message. */
export function suggestForUpload(pages: PositionedText[], profiles: readonly PersonProfile[], allowedIds?: readonly string[], today?: string): UploadSuggestions {
  try {
    const texts = pageTextsOf(pages);
    return { type: suggestDocumentType(texts.join('\n')), metadata: suggestMetadata(texts, profiles, allowedIds, today) };
  } catch { failed(); return { type: { type: null, suggested: false }, metadata: { ...EMPTY } }; }
}
