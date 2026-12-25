// STORY-117 (security, 25 Dec 2026): the context of a value must be POSITIVELY known before it is accepted without a check. Lists of bad wordings never end, so these say what is
// known, and everything else makes the value wait. Nothing here can accept, change or reject a value. Pure; on the device only; nothing is logged.
import { isPanelHeading, nameKey, otherSpecimens, testNameKeys } from './matching.ts';
import specimenWords from './specimen-words.json' with { type: 'json' };
import { dictEntries } from './units.ts';

// ---------- headings
/** Words a report's title is made of, beside the names of panels and tests. A word that dates, repeats, compares or names a sample or a person is never added. */
const TITLE_WORDS = ('and of report reports panel profile package test tests result results selected mixed combined si units conventional continued differential count function annual health check checkup ' +
  'master your snapshot summary abnormal values kidney liver thyroid cardiac department investigation investigations laboratory examination blood serum plasma lipids renal vitamins').split(' ');
const panelPhrases = [...specimenWords.panelHeadings, ...dictEntries.flatMap((e) => (e as unknown as { panels?: string[] }).panels ?? [])].map(nameKey).filter((k) => k !== '');
const IGNORED = new Set(specimenWords.ignore.map(nameKey));
let titles: Set<string> | undefined;
let tests: Set<string> | undefined;

/** Every word of the line belongs to a title word, a panel or a whole test name; `test` says whether only test names made it so. */
function readHeading(text: string): { known: boolean; titled: boolean } {
  titles ??= new Set([...TITLE_WORDS, ...panelPhrases]);
  // a name of one or two letters ("u", "ur") is no heading
  tests ??= new Set(testNameKeys().filter((k) => k.replace(/ /g, '').length >= 3));
  const words = nameKey(text).split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 14 || otherSpecimens(text).length > 0) return { known: false, titled: false };
  // best[i]: the first i words are accounted for (2: with a title or panel word among them)
  const best: number[] = [1, ...words.map(() => 0)];
  for (let i = 0; i < words.length; i++) {
    if (best[i] === 0) continue;
    for (let j = i + 1; j <= words.length; j++) {
      const phrase = words.slice(i, j).join(' ');
      const kind = titles.has(phrase) ? 2 : tests.has(phrase) ? best[i]! : 0;
      if (kind > best[j]!) best[j] = kind;
    }
  }
  return { known: best[words.length]! > 0, titled: best[words.length] === 2 };
}
/** A heading made only of panel names, test names and title words. */
export const isKnownHeading = (text: string): boolean => isPanelHeading(text) || readHeading(text).known;
/** A known heading that cannot be the other half of a test's name: a test name alone ("LDL") is not one. */
export const isExplainedHeading = (text: string): boolean => isPanelHeading(text) || readHeading(text).titled;

// ---------- other known lines
const COLUMN_WORDS = new Set('test tests name investigation parameter observed value values result results unit units biological ref reference range interval flag method sr s no'.split(' '));
/** The head of a result table, made of column words only. */
export const isColumnLine = (text: string): boolean => { const w = nameKey(text).split(' '); return w.every((x) => COLUMN_WORDS.has(x)); };

const PATIENT_LABEL = new RegExp('^(?:' + [
  'age(?: ?/ ?(?:sex|gender))?', 'sex', 'gender', 'referred by', 'ref\\.? ?(?:by|doctor)', '(?:report|lab|patient|visit|bill|order) ?(?:id|no\\.?|number)', 'uhid', 'mrn',
  '(?:sample )?(?:collected|collection|received|registered|reported|printed)(?: (?:on|at|date))?', 'sample (?:date|id|no\\.?)', '(?:report|registration|collection) date', 'date of birth', 'dob', 'date',
].join('|') + ')\\s*[:-]', 'i');
/** The words a patient's block is made of, beside the patient's own name and numbers. */
const BLOCK_WORDS = new Set(('patient s pt client name of the age sex gender referred ref by date dob birth collected collection drawn received registered reported approved printed on at time id no number uhid mrn lab report ' +
  'mr mrs ms miss master baby shri smt sri shrimati kumari mx male female m f y yr yrs year years month months').split(' '));
const MONTHS = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*$/;
// a number behind its label, and the words for when a sample was taken: taken out before the words of a line are read
const NUMBERED = /\b(?:id|no\.?|number|uhid|mrn)\s*[:-]?\s*\S*\d\S*/gi;
const SAMPLE_WHEN = /\bsample (?=(?:date|time|collected|received|drawn)\b)/gi;
/**
 * A line of the patient's block, asked only above the first row of a page: it starts with a label that is not the name's, or it is made of block words, the patient's own name (`patient`, as
 * `nameKey` words) and numbers. A date or a number alone is not one.
 */
export function isPatientLine(text: string, patient: readonly string[]): boolean {
  if (otherSpecimens(text).length > 0) return false;
  const test = /^test name\s*[:-](.*)$/i.exec(text);
  if (test) return isKnownHeading(test[1]!);
  if (PATIENT_LABEL.test(text) || /^(?:referred|ref\.?) by\b/i.test(text)) return true;
  // whose name follows "Name", "Pt" or "Client" is read word by word: another person's is not the patient's block
  const words = nameKey(text.replace(NUMBERED, ' id ').replace(SAMPLE_WHEN, ' ')).split(' ').filter(Boolean);
  return words.some((w) => BLOCK_WORDS.has(w) || patient.includes(w)) && words.every((w) => BLOCK_WORDS.has(w) || patient.includes(w) || MONTHS.test(w) || /^\d+[a-z]{0,2}$/.test(w));
}

const ORGANISATION = /\b(?:lab|labs|laboratory|laboratories|diagnostics?|centre|center|clinic|hospitals?|pathology|healthcare)\s*(?:\||$)/i;
const CONTACT = /\b(?:phone|tel|mobile|email)\b|www\.|@/i;
/** The laboratory's own name or address. Asked only above the first row of a page. */
export const isLetterhead = (text: string): boolean => (ORGANISATION.test(text) || CONTACT.test(text)) && otherSpecimens(text).length === 0;

const SIGNATURE = /^\W*end of (?:the )?report\W*$|\b(?:md|mbbs|dnb|phd|pathologist|biochemist|technician)\W*$|^(?:checked|verified|approved) by\b/i;
const ADVICE = /^(?:(?:the patient should|please|kindly) )?(?:consult|see) (?:a|your) (?:doctor|physician)\.?$/i;
/** A signature, the end of the report or the plain advice to see a doctor. */
export const isSignature = (text: string): boolean => (SIGNATURE.test(text) || ADVICE.test(text)) && otherSpecimens(text).length === 0;
/** Only words that name no specimen although they look like one ("Open 24 Hours": specimen-words.json `ignore`). */
export const isIgnoredPhrase = (text: string): boolean => IGNORED.has(nameKey(text));

// ---------- the sample
/** A sample is blood only when what names it is made of these words and nothing else. */
const BLOOD_SAMPLE = new Set('whole blood serum plasma edta fluoride citrate heparin venous fasting random and'.split(' '));
const SAMPLE = '(?:(?:type|nature|source|kind) of (?:the )?(?:sample|specimen|material)|(?:sample|specimen|material)s?(?:\\(s\\))?(?: (?:type|name|nature|source))?)';
/** With a separator it names a sample wherever it stands; without one, only at the start of a line or cell. */
const SAMPLE_LABELLED = new RegExp(`\\b${SAMPLE}\\s*[:=;|(\\u2013\\u2014-]`, 'i');
const SAMPLE_AT_START = new RegExp(`^${SAMPLE}\\b(?!['\\u2019])`, 'i');
/** After these the line says when or under what number, not what the sample is. */
const NOT_THE_SAMPLE = /^(?:(?:date|time|id|no|number|code|barcode|collected|collection|received|drawn|registered|registration|reported)\b[\s.:=#&/-]*)+(?:(?:on|at)\b[\s:-]*)?/i;
const NEXT_LABEL = /\s(?:patient|name|age|sex|gender|ref\.?|referred|report|collected|received|reported|registered|printed|date|uhid|page)\b[^:]{0,15}:.*$|\s*\|.*$/i;
const prose = (text: string): boolean => (text.match(/(?<![\p{L}])\p{Ll}{2,}/gu)?.length ?? 0) >= 4;

/** True when this line or cell names a sample that is not read as blood, serum or plasma. */
function namesUnknownSample(text: string): boolean {
  const labelled = SAMPLE_LABELLED.exec(text);
  let at = labelled;
  if (at === null) {
    at = SAMPLE_AT_START.exec(text);
    // running words ("Samples were received and processed by the laboratory.") label nothing
    if (at === null || prose(text)) return false;
  }
  let said = text.slice(at.index + at[0].length).replace(/^[\s:=;|(\u2013\u2014-]+/, '').replace(NEXT_LABEL, '').trim();
  const after = NOT_THE_SAMPLE.exec(said);
  // a date, a time or a number with a digit in it
  if (after !== null) return !/^(?:$|\d|[\w/-]*\d)/.test(said.slice(after[0].length));
  // a laboratory called "Sample ... Labs"
  if (labelled === null && ORGANISATION.test(said)) return false;
  said = said.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
  return said === '' ? labelled !== null : !said.split(' ').every((w) => BLOOD_SAMPLE.has(w));
}

/** A sample line that says blood, serum or plasma, or only when or under what number: a known line above a table. */
export const isKnownSampleLine = (text: string): boolean => SAMPLE_AT_START.test(text) && !prose(text) && !namesUnknownSample(text) && otherSpecimens(text).length === 0;

/** True when any line or cell of the file names a sample that is not known to be blood: then nothing in the file is accepted (a sample named on a later page speaks of the earlier ones too). */
export function namesAnotherSample(lines: readonly string[]): boolean {
  return lines.some((line) => namesUnknownSample(line.replace(/\s+/g, ' ').trim()));
}
