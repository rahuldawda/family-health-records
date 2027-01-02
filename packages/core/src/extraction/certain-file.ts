// STORY-108 (security, 23 Dec 2026): a value is accepted without a check only when the app is CERTAIN whose report it is and of which day, for the whole file AND for the page it stands on.
// Lists of odd forms never end, so the rule asks for what must be there and makes everything else wait. Only ever a reason to wait. On the device only; no name or date is logged.
//
// The file is certain when all of this is true:
//  1. Every page was read (no page that is only a picture or could not be read).
//  2. Exactly one patient name, found behind a patient label, after a title, or before an age and sex, and never under two titles (nor under Baby or Master in one place and none in another, nor with a word for a child on some of its lines only).
//  3. No other line that looks like a person: an age or sex on a line that is not labelled Age, Sex or Gender and does not carry the patient's name; ages or sexes that differ; the word
//     "patient" before something other than that name; a line that is only two to four capitalised words and is not a known heading, test, organisation or member of staff.
//  4. One day (a date of birth is left out). With a collection date (collected, sample, drawn, specimen) there is only one, and no received, registered, reported or printed date is before
//     it; later ones are the laboratory's. Without one, the received, registered and reported days (a bare "Date" counts) are one day. A print date alone is no sample date. At most one
//     print day. A date with no known label must be one of those. A date that cannot be read is not certain.
//  5. No heading that says trends, comparison, serial results, progress or a numbered visit, and no table head with two years.
//
// A page's values are accepted only when, besides that,
//  a. the page itself names that patient AND shows that day (the collection day, or without one the report day); or
//  b. the page has no picture, is tied to a page of (a) (its "Page k of m" goes on from that page; without a number it carries the patient's line) and every line of it is accounted for: a result row the parser knows (its test is in the dictionary), a line that is only the patient's label and full name, a heading or note of the closed list below, or a line repeated word for word from
//     a page of (a) (a page number apart). One line that is not accounted for makes the page wait.
// Known limits: under (a) the other lines of the page are held only by the file rules; under (b) a page of another report made of nothing but result rows and these headings is not told
// apart if its printed page number happens to go on from a page of (a). In the file rules a name of one word alone on a line is not seen (holding every such line costs 7 of 121 accepted synthetic values).
import { isMethodLine, isOrdinaryLine } from './known-context.ts';
import { namesThatHold, parseDate } from './metadata.ts';
import { isPanelHeading, matchMarker } from './matching.ts';
import { isListedPanel } from './parse.ts';
import data from './suggest-data.json' with { type: 'json' };

export type Uncertain = 'unread_page' | 'name' | 'person_like' | 'date' | 'trend';

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DATE = new RegExp(`(?<![\\d/.-])(?:\\d{1,2}([-/.])\\d{1,2}\\1\\d{2,4}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?[-\\s/]?${MONTH}\\.?[-\\s,/']*\\d{2,4}|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})(?![\\d/]|\\.\\d)`, 'gi');
const BIRTH = /\b(?:dob|d\.o\.b|birth)\b/i;
/** The day someone became a customer says nothing of the report. */
const NOT_OF_THE_REPORT = /\b(?:customer|client|member) since\b[\s:.-]*$/i;
// what a date is of: the label word nearest before it decides ("Sample Received" is a receipt, "Received by: x  Collected:" a collection)
const DATE_KIND = /\b(?:(receiv|regist)|(report(?:ed|s)? generat|report|approv|releas|authori[sz]|verified)|(print|generat)|(sampl|collect|drawn|specimen))\w*/gi;
const AGE = /(?<![\d.<>\u2264\u2265-])\b(\d{1,3})\s*(years?|yrs?|y|months?|mths?|days?)\b(?!\s*[-\u2013])/i;
const AGE_LABEL = /\b(?:age|sex|gender)\b/i;
const LABELLED_AGE = /\bage\b[^\d]{0,15}(\d{1,3})(?![\d-])/i;
const SEX = /\b(male|female)\b|\/\s*(m|f)\b/i;
const BAND = /\b(?:male|female)s?\b\s*[:\u2013-]?\s*(?:[<>\u2264\u2265]|\d+(?:\.\d+)?\s*(?:-|\u2013|to\b)|up ?to\b|below\b|above\b|less\b|more\b)/i;
const TREND = /\b(?:trends?|comparative|comparison|cumulative|results? over time|compare|serial results?|progress report|visit \d+)\b|^(?:result |test )?history$|^(?:earlier|old|last) reports?\b|^baseline(?: (?:report|results?|values?))? ?:?$|^follow[ -]?up(?: (?:report|results?|values?))? ?:?$/i;
/** "14 / 03 / 2026" is a date too. */
const SPACED_DATE = /(\d)[ \t]*([/.-])[ \t]*(\d{1,2})[ \t]*\2[ \t]*(\d{4})(?!\d)/g;
// "UHID No:", "MRN No.", "Patient ID No:" and "UHID/IP No:" are the same labels. The number is compared without its spaces and marks, so "AB-1001" and "AB 1001" are one; digits that
// follow after a space belong to it unless they begin a date or an age.
const PATIENT_NUMBER = /\b(?:patient ?(?:id|no|number)|pat\.? ?id|pid|uhid|mrn)\b(?:\s*\/\s*(?:ip|op)\b)?(?:\s*\.?\s*(?:no|number|id)\b)?\W*((?:[a-z]{1,4} )?[a-z]*\s?[-./]?\s?\d[\w/-]*(?:[.]\d+)*(?: \d+(?![-./:\d\w])(?! ?(?:y|yrs|years|months)\b))*)/gi;
const BARE_DATE = /\b(?:date|dated)\s*[:-]?\s*$/i;
const NAME_SHAPE = /^\p{Lu}[\p{L}'.]*(?:\s+\p{Lu}[\p{L}'.]*){1,3}$/u;
const AFTER_PATIENT = new Set(['id', 'no', 'number', 'name', 'information', 'info', 'details', 'detail', 'copy', 'report', 'type', 'age', 'sex']);
/** Words that make a line of capitalised words a heading, a column head, an organisation or a member of staff, not a person. */
const NOT_A_NAME = new Set([...data.orgWords, ...(
  'report reports profile panel test tests result results unit units value values reference range interval investigation parameter method count function examination routine complete blood serum urine ' +
  'chemistry biochemistry haematology hematology immunology serology pathology microbiology clinical health checkup check annual summary snapshot overview selected abnormal combined page end note notes ' +
  'important information remarks comments interpretation department sample specimen date time status final your confidential document thyroid lipid liver kidney renal vitamin diabetes ' +
  'electrolytes differential glucose cholesterol studies analysis level levels screening package dr prof doctor consultant pathologist technician referred verified approved signed md mbbs dnb phd ' +
  'biochemist signatory laboratory colour color appearance clear pale yellow trace nil negative positive absent present protein ketones name age sex gender quality control internal external previous past old history').split(' ')]);

// The closed list of (b): the headings and notes as the parser defines them, each the WHOLE line. Add a form here only with its tests.
const CLOSED_LIST: readonly RegExp[] = [
  // the head of a result table, made of column words only
  /^(?:(?:test name|test|tests|investigation|parameter|observed value|result|results|value|units?|(?:biological )?ref(?:erence|\.)?(?: range| interval)?|flag|method) ?)+$/i,
  /^(?:interpretation|interpretive|interpretative|guidelines?) ?:?$/i,
  /^(?:sample|specimen)(?: type)? ?[:-]? ?(?:whole blood|blood|serum|plasma|edta)(?: blood)?$/i,
  /^page \d+ ?(?:of|\/) ?\d+$/i,
  /^\W*end of (?:the )?report\W*$/i,
  // one more band of a reference range
  /^(?:male|female|pregnancy|borderline|high|desirable|optimal|normal) ?[:-]? ?(?:(?:[<>\u2264\u2265]|below|less than|up ?to|above|more than) ?\d+(?:\.\d+)?|\d+(?:\.\d+)? ?(?:-|\u2013|to) ?\d+(?:\.\d+)?)(?: ?[\w\u00b5\u03bc]+\/[\w\u00b5\u03bc^]+| ?%)?$/i,
];

// a title changes who is meant: Mrs. and Baby of one name are two people
const TITLES = 'mr|mrs|ms|miss|master|baby|shri|smt|sri|shrimati|kumari|mx';
const CHILD = /\b(?:baby|master|mast|infant|new ?born|neonate|twin|child|b\/o)\b/i;
const prose = (line: string): boolean => (line.match(/(?<![\p{L}])\p{Ll}{2,}/gu)?.length ?? 0) >= 4;
const tokens = (s: string): string[] => s.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

interface Days { sampled: Set<string>; received: Set<string>; reported: Set<string>; printed: Set<string>; unlabelled: Set<string> }
const noDays = (): Days => ({ sampled: new Set(), received: new Set(), reported: new Set(), printed: new Set(), unlabelled: new Set() });
const tidy = (raw: string): string => raw.replace(/\s+/g, ' ').trim();

/** Adds the dates of a line to `days` by what each is of; false when one cannot be read. A date of birth is left out. */
function readDays(line: string, days: Days, ownContext = false): boolean {
  // the day a guideline or a method changed, in running text with no label of a report, dates no result (STORY-124)
  const told = ownContext && (prose(line) || !line.includes(':')) && (line.match(/(?<![\p{L}])\p{Ll}{2,}/gu)?.length ?? 0) >= 3;
  let from = 0;
  for (const m of line.matchAll(DATE)) {
    const label = line.slice(from, m.index);
    from = m.index + m[0].length;
    if (BIRTH.test(label) || NOT_OF_THE_REPORT.test(label)) continue;
    const day = parseDate(m[0]);
    if (day === null) return false;
    const kind = [...label.matchAll(DATE_KIND)].at(-1);
    if (told && kind === undefined) continue;
    const to = kind === undefined ? (BARE_DATE.test(label) ? days.reported : days.unlabelled) : kind[1] ? days.received : kind[2] ? days.reported : kind[3] ? days.printed : days.sampled;
    to.add(day);
  }
  return true;
}

/** The one day of the values: the collection day, else the one day of the laboratory. Null when there is none or more than one. */
function theDay({ sampled, received, reported, printed, unlabelled }: Days): string | null {
  const lab = new Set([...received, ...reported]);
  if (sampled.size > 1 || printed.size > 1) return null;
  const [taken] = sampled;
  const known = [...sampled, ...lab, ...printed];
  if (taken === undefined ? lab.size !== 1 : known.some((d) => d < taken)) return null;
  return [...unlabelled].every((d) => known.includes(d)) ? (taken ?? [...lab][0]!) : null;
}

/** A product's or a package's name: no person is called so. */
const PRODUCT = /\b(?:package|plan|profile|check-?up|panel|screening|basic|essential|advanced|premium|platinum|diamond|gold|silver|executive|comprehensive|full body)\b/i;
/** `ownContext` (STORY-124): asked for results whose page prints its own patient and sample above its table, or which stand under a heading of their own test and sample. There an unknown line above a result
 *  holds it already (parse.ts), so a line of capitalised words elsewhere ("Heavy Exercise") is not asked to be a person. Everything else is the same. */
export function certainFile(pageTexts: readonly string[], unreadPages = 0, ownContext = false): Uncertain | null {
  if (unreadPages > 0) return 'unread_page';
  const names = namesThatHold([...pageTexts]);
  if (names.length !== 1) return 'name';
  const own = tokens(names[0]!);
  // every place the name stands, with the title before it: two titles, or Baby or Master in one place and none in another, are two people
  const titled = new RegExp(`(?:(?<![\\p{L}])(${TITLES})(?![\\p{L}])\\.?[ \\t]*)?(?<![\\p{L}])${own.join('[^\\p{L}\\n]+')}(?![\\p{L}])`, 'giu');
  const titles = new Set([...pageTexts.join('\n').matchAll(titled)].map((m) => (m[1] ?? '').toLowerCase()));
  if ([...titles].filter(Boolean).length > 1 || (titles.size > 1 && (titles.has('baby') || titles.has('master')))) return 'name';
  const carriesName = (words: readonly string[]): boolean => own.every((w) => words.includes(w));
  // a word for a child anywhere on a line with the name, in one place and not in another
  const child = new Set(pageTexts.flatMap((t) => t.split('\n')).filter((l) => carriesName(tokens(l)) && !prose(l)).map((l) => CHILD.test(l)));
  if (child.size > 1) return 'name';
  // STORY-117 M-A: one name with two dates of birth or two patient numbers is two people
  const ages = new Set<string>(), sexes = new Set<string>(), births = new Set<string>(), ids = new Set<string>(), days = noDays();
  // a line that heads most pages and has no number on it names the product, whatever it says of men or women
  const pagesWith = new Map<string, number>();
  for (const page of pageTexts) for (const l of new Set(page.split('\n').map(tidy))) pagesWith.set(l, (pagesWith.get(l) ?? 0) + 1);
  const product = (line: string): boolean => !/\d/.test(line) && !AGE_LABEL.test(line) && !new RegExp(`(?<![\\p{L}])(?:${TITLES})(?![\\p{L}])`, 'iu').test(line) && PRODUCT.test(line);
  for (const page of pageTexts) {
    let before: string[] = [];
    for (const raw of page.split('\n')) {
      const under = before;
      before = tokens(raw);
      const line = tidy(raw).replace(SPACED_DATE, '$1$2$3$2$4');
      if (line === '') continue;
      const words = tokens(line);
      for (const m of line.matchAll(DATE)) if (BIRTH.test(line.slice(Math.max(0, m.index - 20), m.index))) births.add(parseDate(m[0]) ?? m[0]);
      for (const m of line.matchAll(PATIENT_NUMBER)) ids.add(m[1]!.toLowerCase().replace(/[^a-z0-9]/g, ''));
      // dates first, so that their numbers are not read as ages or years
      if (!readDays(line, days, ownContext)) return 'date';
      const rest = line.replace(DATE, ' ');
      if (prose(line)) continue;
      if (line.length <= 60 && TREND.test(line)) return 'trend';
      if (new Set(rest.match(/(?<![\d.,])(?:19|20)\d{2}(?![\d.,])/g)).size > 1 && /\p{L}{2}/u.test(rest)) return 'trend';
      // "Age > 19 years" and a head of two columns, "Male  Female", are of a table of limits
      const aged = rest.replace(/[<>\u2264\u2265]=?\s*\d+\s*(?:years?|yrs?|months?)\b/gi, ' ');
      const both = /\bmale\b/i.test(aged) && /\bfemale\b/i.test(aged);
      const age = AGE.exec(aged), sex = BAND.test(aged) || both || product(line) ? null : SEX.exec(aged), labelled = AGE_LABEL.test(aged);
      // his age and sex on a line of their own, right under his name
      const his = carriesName(under) && words.every((w) => /^(?:male|female|m|f|y|yr|yrs|years?)$/.test(w));
      if (line.length <= 60 || labelled) {
        if ((age || sex) && !labelled && !his && !carriesName(words)) return 'person_like';
        const years = age ?? LABELLED_AGE.exec(aged);
        if (years) ages.add(`${years[1]} ${(years[2] ?? 'y')[0]!.toLowerCase()}`);
        if (sex) sexes.add((sex[1] ?? sex[2])![0]!.toLowerCase());
      }
      const patient = /\bpatient\b(?!['\u2019])\s*[:-]?\s*(\p{Lu}[\p{L}'.]*)/iu.exec(rest);
      if (patient && /^\p{Lu}/u.test(patient[1]!) && !AFTER_PATIENT.has(patient[1]!.toLowerCase().replace(/\.$/, '')) && !carriesName(words)) return 'person_like';
      const bare = rest.replace(/\([^)]*\)\s*$/, '').trim();
      if (!ownContext && NAME_SHAPE.test(bare) && words.some((w) => w.length > 2) && !carriesName(words) && !words.some((w) => NOT_A_NAME.has(w)) && !isOrdinaryLine(line) && !isMethodLine(line) && !isPanelHeading(bare) && matchMarker(bare, { section: '', unit: null, reportNames: [] }).marker_code === null) return 'person_like';
    }
  }
  if (ages.size > 1 || sexes.size > 1 || births.size > 1 || ids.size > 1) return 'person_like';
  return theDay(days) === null ? 'date' : null;
}

/** A line made of nothing but rows the parser knows on this page (two columns share a line). */
function onlyRows(line: string, rows: readonly string[]): boolean {
  const left = line.toLowerCase().split(' ');
  let used = false;
  for (const row of rows) {
    const words = tidy(row).toLowerCase().split(' ');
    const rest = [...left];
    if (words.every((w) => { const at = rest.indexOf(w); if (at >= 0) rest.splice(at, 1); return at >= 0; })) { left.splice(0, left.length, ...rest); used = true; }
  }
  return used && left.length === 0;
}

// "Patient: <the name>" and nothing else, as a continuation page prints it: the label, at most a title, then every word of the name in its order. A digit, another word or a missing one fails.
const PATIENT_ONLY = /^(?:patient name|name of (?:the )?patient|patient) ?[:-] ?(?:(?:mr|mrs|ms|miss|master|baby|shri|smt|sri|shrimati|kumari|mx)\b\.? ?)?([\p{L} .'-]+)$/iu;

export interface CertainPage { page: number; text: string; /** `raw_text` of each row on this page whose test the dictionary knows. */ rows: readonly string[]; /** The page has a picture, or it is not known: (b) cannot read what it says. */ pictures: boolean }

/** The pages whose values may be accepted (the rules above). */
export function certainPages(pages: readonly CertainPage[], unreadPages = 0, ownContext = false): Set<number> {
  const texts = pages.map((p) => p.text);
  if (certainFile(texts, unreadPages, ownContext) !== null) return new Set();
  const key = (name: string): string => tokens(name).sort().join(' ');
  const patient = key(namesThatHold(texts)[0]!);
  const linesOf = (text: string): string[] => text.split('\n').map(tidy).filter(Boolean);
  const daysOf = (lines: readonly string[]): Days => { const d = noDays(); for (const l of lines) readDays(l.replace(SPACED_DATE, '$1$2$3$2$4'), d, ownContext); return d; };
  const all = daysOf(texts.flatMap(linesOf));
  const day = theDay(all)!;
  const own = pages.filter((p) => {
    const names = namesThatHold([p.text]);
    const d = daysOf(linesOf(p.text));
    return names.length === 1 && key(names[0]!) === patient && (all.sampled.size > 0 ? d.sampled.has(day) : d.received.has(day) || d.reported.has(day));
  });
  // a running header or footer is the same on every page but for its page number
  const unnumbered = (line: string): string => line.replace(/\bpage \d+ ?(?:of|\/) ?\d+\b/i, 'page');
  const repeated = new Set(own.flatMap((p) => linesOf(p.text).map(unnumbered)));
  const name = tokens(namesThatHold(texts)[0]!).join(' ');
  const isPatient = (line: string): boolean => { const said = PATIENT_ONLY.exec(line)?.[1]; return said !== undefined && tokens(said).join(' ') === name; };
  const accounted = (line: string, rows: readonly string[]): boolean => isPatient(line) || repeated.has(unnumbered(line)) || isOrdinaryLine(line) || isMethodLine(line) || isPanelHeading(line) || isListedPanel(line) || CLOSED_LIST.some((re) => re.test(line)) || onlyRows(line, rows);
  // (b) needs a tie to a page of (a): a printed "Page k of m" goes on from it (same m, k moved as the page is in the file); a page with no number needs the patient's line
  const numbers = (p: CertainPage): [number, number][] => [...p.text.matchAll(/\bpage ?(?:no\b\.?|number)? ?[:.-]? ?(\d+) ?(?:of|\/) ?(\d+)\b/gi)].map((m) => [Number(m[1]), Number(m[2])]);
  const tied = (p: CertainPage): boolean => {
    const mine = numbers(p);
    if (mine.length === 0) return linesOf(p.text).some(isPatient);
    return own.some((o) => numbers(o).some(([k, m]) => mine.every(([j, n]) => n === m && j - k === p.page - o.page)));
  };
  return new Set(pages.filter((p) => own.includes(p) || (!p.pictures && tied(p) && linesOf(p.text).every((l) => accounted(l, p.rows)))).map((p) => p.page));
}
