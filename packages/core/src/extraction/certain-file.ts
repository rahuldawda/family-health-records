// STORY-108 (security, 23 Dec 2026): a file's values are accepted without a check only when the app is CERTAIN whose report it is and of which day. Lists of odd forms never end, so the rule
// asks for what must be there and makes everything else wait. Only ever a reason to wait. On the device only; no name or date is logged.
//
// A file is certain when all of this is true of the whole file:
//  1. Every page was read (no page that is only a picture or could not be read).
//  2. Exactly one patient name, found behind a patient label, after a title, or before an age and sex.
//  3. No other line that looks like a person: an age or sex on a line that is not labelled Age, Sex or Gender and does not carry the patient's name; ages or sexes that differ; the word
//     "patient" before something other than that name; a line that is only two to four capitalised words and is not a known heading, test, organisation or member of staff.
//  4. At least one date. At most one sample day, one report or approval day and one print day (a date of birth is left out). A date with no known label must be one of those, or the only
//     date of the file. A date that cannot be read is not certain.
//  5. No heading that says trends or comparison, and no table head with two years.
import { namesThatHold, parseDate } from './metadata.ts';
import { isPanelHeading, matchMarker } from './matching.ts';
import data from './suggest-data.json' with { type: 'json' };

export type Uncertain = 'unread_page' | 'name' | 'person_like' | 'date' | 'trend';

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DATE = new RegExp(`(?<![\\d/.-])(?:\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?[-\\s/]?${MONTH}\\.?[-\\s,/']*\\d{2,4}|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})(?![\\d/])`, 'gi');
const BIRTH = /\b(?:dob|d\.o\.b|birth)\b/i;
const PRINTED = /\b(?:print(?:ed)?|generat(?:ed|ion))\b/i;
const REPORTED = /\b(?:report(?:ed|ing)?|approv(?:ed|al)|releas(?:ed|e)|authori[sz]ed|verified)\b/i;
const SAMPLED = /\b(?:sampl(?:e|ed|ing)|collect(?:ed|ion)|regist(?:ered|ration)|receiv(?:ed)|drawn|specimen)\b/i;
const AGE = /(?<![\d.<>\u2264\u2265-])\b(\d{1,3})\s*(years?|yrs?|y|months?|mths?|days?)\b(?!\s*[-\u2013])/i;
const AGE_LABEL = /\b(?:age|sex|gender)\b/i;
const LABELLED_AGE = /\bage\b[^\d]{0,15}(\d{1,3})(?![\d-])/i;
const SEX = /\b(male|female)\b|\/\s*(m|f)\b/i;
const BAND = /\b(?:male|female)s?\b\s*[:\u2013-]?\s*(?:[<>\u2264\u2265]|\d+(?:\.\d+)?\s*(?:-|\u2013|to\b)|up ?to\b|below\b|above\b|less\b|more\b)/i;
const TREND = /^(?:trends?|comparative|comparison|cumulative)\b/i;
const NAME_SHAPE = /^\p{Lu}[\p{L}'.]*(?:\s+\p{Lu}[\p{L}'.]*){1,3}$/u;
const AFTER_PATIENT = new Set(['id', 'no', 'number', 'name', 'information', 'info', 'details', 'detail', 'copy', 'report', 'type', 'age', 'sex']);
/** Words that make a line of capitalised words a heading, a column head, an organisation or a member of staff, not a person. */
const NOT_A_NAME = new Set([...data.orgWords, ...(
  'report reports profile panel test tests result results unit units value values reference range interval investigation parameter method count function examination routine complete blood serum urine ' +
  'chemistry biochemistry haematology hematology immunology serology pathology microbiology clinical health checkup check annual summary snapshot overview selected abnormal combined page end note notes ' +
  'important information remarks comments interpretation department sample specimen date time status final your confidential document thyroid lipid liver kidney renal vitamin diabetes ' +
  'electrolytes differential glucose cholesterol studies analysis level levels screening package dr prof doctor consultant pathologist technician referred verified approved signed md mbbs dnb phd ' +
  'biochemist signatory laboratory colour color appearance clear pale yellow trace nil negative positive absent present protein ketones name age sex gender quality control internal external previous past old history').split(' ')]);

const prose = (line: string): boolean => (line.match(/(?<![\p{L}])\p{Ll}{2,}/gu)?.length ?? 0) >= 4;
const tokens = (s: string): string[] => s.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

export function certainFile(pageTexts: readonly string[], unreadPages = 0): Uncertain | null {
  if (unreadPages > 0) return 'unread_page';
  const names = namesThatHold([...pageTexts]);
  if (names.length !== 1) return 'name';
  const own = tokens(names[0]!);
  const carriesName = (words: readonly string[]): boolean => own.every((w) => words.includes(w));
  const ages = new Set<string>(), sexes = new Set<string>(), sampled = new Set<string>(), reported = new Set<string>(), printed = new Set<string>(), unlabelled = new Set<string>();
  for (const page of pageTexts) {
    for (const raw of page.split('\n')) {
      const line = raw.replace(/\s+/g, ' ').trim();
      if (line === '') continue;
      const words = tokens(line);
      // dates first, so that their numbers are not read as ages or years
      let from = 0;
      for (const m of line.matchAll(DATE)) {
        const label = line.slice(from, m.index);
        from = m.index + m[0].length;
        if (BIRTH.test(label)) continue;
        const day = parseDate(m[0]);
        if (day === null) return 'date';
        (SAMPLED.test(label) ? sampled : PRINTED.test(label) ? printed : REPORTED.test(label) ? reported : unlabelled).add(day);
      }
      const rest = line.replace(DATE, ' ');
      if (prose(line)) continue;
      if (line.length <= 60 && TREND.test(line)) return 'trend';
      if (new Set(rest.match(/(?<![\d.,])(?:19|20)\d{2}(?![\d.,])/g)).size > 1 && /\p{L}{2}/u.test(rest)) return 'trend';
      const age = AGE.exec(rest), sex = BAND.test(rest) ? null : SEX.exec(rest), labelled = AGE_LABEL.test(rest);
      if (line.length <= 60 || labelled) {
        if ((age || sex) && !labelled && !carriesName(words)) return 'person_like';
        const years = age ?? LABELLED_AGE.exec(rest);
        if (years) ages.add(`${years[1]} ${(years[2] ?? 'y')[0]!.toLowerCase()}`);
        if (sex) sexes.add((sex[1] ?? sex[2])![0]!.toLowerCase());
      }
      const patient = /\bpatient\b(?!['\u2019])\s*[:-]?\s*(\p{Lu}[\p{L}'.]*)/iu.exec(rest);
      if (patient && /^\p{Lu}/u.test(patient[1]!) && !AFTER_PATIENT.has(patient[1]!.toLowerCase().replace(/\.$/, '')) && !carriesName(words)) return 'person_like';
      const bare = rest.replace(/\([^)]*\)\s*$/, '').trim();
      if (NAME_SHAPE.test(bare) && words.some((w) => w.length > 2) && !carriesName(words) && !words.some((w) => NOT_A_NAME.has(w)) && !isPanelHeading(bare) && matchMarker(bare, { section: '', unit: null, reportNames: [] }).marker_code === null) return 'person_like';
    }
  }
  if (ages.size > 1 || sexes.size > 1) return 'person_like';
  const known = new Set([...sampled, ...reported, ...printed]);
  if (sampled.size > 1 || reported.size > 1 || printed.size > 1) return 'date';
  if (known.size === 0) return unlabelled.size === 1 ? null : 'date';
  return [...unlabelled].every((d) => known.has(d)) ? null : 'date';
}
