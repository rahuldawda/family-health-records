// STORY-117 (security, 25 Dec 2026): the context of a value must be POSITIVELY known before it is accepted without a check. Lists of bad wordings never end, so these say what is
// known, and everything else makes the value wait. Nothing here can accept, change or reject a value. Pure; on the device only; nothing is logged.
import { isPanelHeading, nameKey, otherSpecimens, testNameKeys } from './matching.ts';
import { METHOD_ONLY } from './method-words.ts';
import specimenWords from './specimen-words.json' with { type: 'json' };
import { dictEntries } from './units.ts';

// ---------- the whole line, or nothing
// ONE RULE FOR EVERY RECOGNISER HERE AND IN parse.ts `holdUnderUnknown` (security, 25 Dec 2026): a line is known only when everything on it is. One known part never makes the rest known.
/** `nameKey` drops every letter that is not A to Z, so a line with any other letter has words no recogniser here has read: it is not known. */
export const hasUnreadLetters = (text: string): boolean => /(?![a-z])\p{L}/iu.test(text.normalize('NFKC').replace(/[\u00b5\u03bc]/g, ''));
/** A word that dates or repeats. No name, address, number or place that carries one is known. */
export const WHEN = /\b(?:previous|prev|prior|earlier|last|old|yesterday|years?|months?|weeks?|days?|jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/i;

// ---------- headings
/** Words a report's title is made of, beside the names of panels and tests. A word that dates, repeats, compares or names a sample or a person is never added. */
const TITLE_WORDS = ('and of report reports panel profile package test tests result results selected mixed combined si units conventional continued differential count function annual health check checkup ' +
  'master your snapshot summary marker markers advance advanced basic extended comprehensive studies study quantitative qualitative abnormal values kidney liver thyroid cardiac department investigation investigations laboratory examination blood serum plasma lipids renal vitamins').split(' ');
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
  if (words.length === 0 || words.length > 14 || hasUnreadLetters(text) || otherSpecimens(text).length > 0) return { known: false, titled: false };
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
export const isKnownHeading = (text: string): boolean => !hasUnreadLetters(text) && (isPanelHeading(text) || readHeading(text).known);
/**
 * "Thyroid Profile (FT3, FT4 and TSH)", "Lipoproteins Panel (A1, B)": a profile or panel whose brackets list its tests. Every piece must be a whole listed name of a test, alone or behind the word in
 * front of "profile" (security M1). When the pieces need that word it is the beginning of their names; else it must be known itself.
 */
export function listsItsTests(text: string): boolean {
  const m = /^(.+?)\s+(?:profile|panel)\s*\(([^()]+)\)$/i.exec(text.trim());
  if (m === null || hasUnreadLetters(text) || otherSpecimens(text).length > 0) return false;
  const names = new Set(testNameKeys()), lead = nameKey(m[1]!).replace(/s$/, '');
  const pieces = m[2]!.split(/,|;|&|\band\b/i).map(nameKey).filter((p) => p !== '');
  const behind = pieces.some((p) => names.has(`${lead} ${p}`));
  return pieces.length > 0 && pieces.every((p) => (p.length >= 2 && names.has(p)) || names.has(`${lead} ${p}`)) && (behind || isKnownHeading(`${m[1]!} profile`));
}
/** A known heading that cannot be the other half of a test's name: a test name alone ("LDL") is not one. */
export const isExplainedHeading = (text: string): boolean => !hasUnreadLetters(text) && (isPanelHeading(text) || readHeading(text).titled);

// ---------- the head of a table
const COLUMN_WORDS = new Set('test tests name investigation parameter observed value values result results unit units biological bio ref reference range interval flag method sr s no'.split(' '));
/** The head of a result table, made of column words only. */
export const isColumnLine = (text: string): boolean => !hasUnreadLetters(text) && nameKey(text).split(' ').every((x) => COLUMN_WORDS.has(x));

// ---------- the patient's block
// A line of the block is labels, each with a value that FITS it: a heading of another section behind "Date:" or "Report ID:" is not a date and not a number. Read as `nameKey` words.
type Kind = 'date' | 'id' | 'age' | 'doctor' | 'test' | 'name' | 'lab' | 'processed' | 'sample' | 'kept' | 'status';
const LABELS: [string, Kind][] = ([
  ['date', 'date of birth|dob|birth date|sample date|sample collected|sample received|sample collection date|sample collected on|sample received on|collected|collected on|collected at|collection date|received|received on|registered|registered on|reported|reported on|printed|printed on|approved on|drawn|report date|registration date|report generated on|generated on|customer since|client since|member since|date'],
  ['id', 'barcode no|barcode|report id|report no|report number|lab id|lab no|lab number|patient id|patient no|patient number|visit id|visit no|bill no|order id|uhid ip no|uhid no|uhid|mrn no|mrn|patient id no|sample id|sample no|booking id|booking no|accession no|customer id|client id|client code'],
  ['age', 'age sex|age gender|age|sex|gender'],
  ['doctor', 'referred by|ref by|ref doctor|referring doctor'],
  ['test', 'test name'],
  ['sample', 'sample type|specimen type|type of sample|type of specimen'],
  ['kept', 'sample temperature|specimen temperature|temperature'],
  ['status', 'report status|status'],
  ['lab', 'lab name|laboratory name|centre name|center name'],
  ['processed', 'processed at'],
  ['name', 'patient s name|patient name|name of the patient|name of patient|client name|pt name|prepared for|name|patient|client|pt'],
] as [Kind, string][]).flatMap(([kind, list]) => list.split('|').map((l): [string, Kind] => [l, kind])).sort((a, b) => b[0].length - a[0].length);
/** Stands for the patient's whole name, so that a label word inside it ("Test Patient A") is not read as a label. */
const NAME = '\u00a7';
const MONTH_WORD = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)$|^(?:january|february|march|april|june|july|august|september|october|november|december)$/;
const TITLE = new Set('mr mrs ms miss master baby shri smt sri shrimati kumari mx'.split(' '));
const AGE_WORD = /^(?:\d{1,3}(?:y|yr|yrs|years|m|f|mo|months?|d|days?)?|y|yr|yrs|year|years|month|months|days|m|f|o|male|female)$/;
// the letters glued to a number are read too ("BILE123", "QC1")
const isNumber = (w: string[]): boolean => {
  const first = w.findIndex((x) => /\d/.test(x));
  // three words before a number are more than a prefix; a year beside another number dates something
  if (first < 0 || first > 2 || (w.filter((x) => /\d/.test(x)).length > 1 && w.some((x) => /^(?:19|20)\d\d$/.test(x)))) return false;
  return w.every((x, i) => {
    const letters = x.replace(/\d+/g, ' ').trim();
    if (/^(?:qc|control)$/.test(letters) || WHEN.test(letters) || otherSpecimens(letters).length > 0 || isMaterialAlone(letters)) return false;
    return /\d/.test(x) || (i < first && x.length <= 4);
  });
};
const areNameWords = (w: string[]): boolean => w.every((x) => /^\p{L}+$/u.test(x) && !headingWord(x) && !WHEN.test(x));
const fits: Record<Exclude<Kind, 'test'>, (w: string[]) => boolean> = {
  // one date behind one label: a second year or a second month is something else on the line
  date: (w) => w.filter((x) => /^(?:19|20)\d\d$/.test(x)).length <= 1 && w.filter((x) => MONTH_WORD.test(x)).length <= 1 && w.every((x) => /^\d+(?:st|nd|rd|th)?$|^t\d+$|^\d+t\d+$|^(?:am|pm|at|on|time|hrs|hours|ist)$/.test(x) || /^\d{1,2}(?:am|pm)$/.test(x) || /^\d{1,2}[a-z]{3}\d{2,4}$/.test(x) || MONTH_WORD.test(x)),
  // a number, with at most a short prefix before it: a word behind the number is something else on the line
  id: (w) => w.length === 0 || (w.length <= 4 && isNumber(w)),
  age: (w) => w.every((x) => AGE_WORD.test(x)),
  // "Dr." and a name, or no doctor; a qualification may follow
  doctor: (w) => w.length === 0 || /^(?:self|n a|na|nil)$/.test(w.join(' ')) || (w[0] === 'dr' && w.length >= 2 && w.length <= 6 && areNameWords(w.slice(1))),
  lab: (w) => w.length === 0 || isOrganisationLine(w.join(' ')),
  sample: (w) => w.length > 0 && w.every((x) => BLOOD_SAMPLE.has(x)),
  kept: (w) => /^(?:maintained|ambient|room temperature|refrigerated|frozen|cold|ok|normal)$/.test(w.join(' ')),
  status: (w) => /^final(?: report)?$/.test(w.join(' ')),
  processed: (w) => isLaboratoryName(w.join(' ')),
  name: (w) => w.every((x) => x === NAME || TITLE.has(x) || AGE_WORD.test(x)),
};
/**
 * A line of the patient's block, asked only above the first row of a page: labels with values that fit them, before them at most the patient's own name (`patient`, as `nameKey`
 * words), title, age and sex. Another person's name fits no label. A date or a number alone is not one.
 */
export function isPatientLine(text: string, patient: readonly string[]): boolean {
  if (hasUnreadLetters(text) || otherSpecimens(text).length > 0) return false;
  let line = ` ${nameKey(text)} `;
  if (patient.length > 0) line = line.split(` ${patient.join(' ')} `).join(` ${NAME} `);
  const words = line.split(' ').filter(Boolean);
  const parts: { kind: Kind; value: string[] }[] = [{ kind: 'name', value: [] }];
  for (let i = 0; i < words.length;) {
    const label = LABELS.find(([l]) => { const n = l.split(' '); return n.every((x, j) => words[i + j] === x); });
    if (label) { parts.push({ kind: label[1], value: [] }); i += label[0].split(' ').length; } else parts.at(-1)!.value.push(words[i++]!);
  }
  if (parts.length === 1 && !words.some((w) => w === NAME || /^(?:male|female|yrs?|years)$/.test(w))) return false;
  return parts.every((p) => (p.kind === 'test' ? isKnownHeading(p.value.join(' ')) : fits[p.kind](p.value)));
}

// ---------- the laboratory
const ORGANISATION = /\b(?:lab|labs|laboratory|laboratories|diagnostics?|centre|center|clinic|hospitals?|pathology|healthcare)\s*\|?$/i;
/** Two words of an organisation ("Diagnostics Lab", "Path Labs"): no section of a report is called that. */
const ORGANISATION_TWICE = /\b(?:diagnostics?|path|pathology|health|healthcare|medical)\s+(?:lab|labs|laboratory|laboratories|centre|center|clinic)\s*\|?$/i;
/** An Indian postal address: it starts with a number or a building word, has a word of an address and a comma, and ends in a six-figure PIN. No label, date word or title word in it. */
const ADDRESS = /^(?=(?:no\b|h\.? ?no\b|#|\d|plot|flat|shop|door|floor|sector|unit|building)[^:=]*,)(?!(?:19|20)\d\d\b)(?=.*\b(?:road|rd|street|marg|lane|nagar|colony|sector|floor|plot|building|complex|chowk|cross|main|opp|near)\b)[\p{L}\p{N} ,.'#/()-]+?[ ,-]\s?\d{3}\s?\d{3}\.?$/iu;
const isAddress = (text: string): boolean => ADDRESS.test(text) && TOWN_AND_PIN.test(text) && !WHEN.test(text) && !NEVER_IN_A_NAME.test(text) && !namesMaterial(text) && !nameKey(text).split(' ').some(headingWord);
/** A way to reach someone: an e-mail or web address, or a telephone number behind its label. */
const CONTACT = /(?:\b(?:e-?mail|web(?:site)?)\b\s*[:.-]?\s*)?(?:[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?:https?:\/\/|www\.)[\w./-]+)|\b(?:phone|ph|tel|telephone|mobile|mob|fax|helpline|call(?: us)?|contact)\b(?:\s*no\b)?\s*[.:-]*\s*\+?\d[\d ()/-]{4,}\d/gi;
/** The words of an address and of a name are free by nature; a person's title, a material or a word for an old or a quality-control paper still does not belong in one. */
const NEVER_IN_A_NAME = /\b(?:mr|mrs|ms|master|smt|shri|kumari|qc|control|duplicate|repeat|archived|copy|patient)\b|\b[sdw]\/o\b/i;
const namesMaterial = (text: string): boolean => ` ${nameKey(text)} `.split(' ').some((w) => w !== '' && specimenWords.aloneWords.map(nameKey).includes(w));
/** At most two words of a town between the last comma and the PIN. */
const TOWN_AND_PIN = /,\s*\p{L}+\.?(?:[ -]\p{L}+\.?){0,1}\s*[ ,-]\s?\d{3}\s?\d{3}\.?$/u;
const headingWord = (w: string): boolean => (titleWords ??= new Set(TITLE_WORDS.filter((t) => t !== 'laboratory' && t !== 'health'))).has(w);
let titleWords: Set<string> | undefined;
const nameable = (text: string): boolean => !/[:=\d]/.test(text) && !WHEN.test(text) && !NEVER_IN_A_NAME.test(text) && !namesMaterial(text) && !hasUnreadLetters(text) && otherSpecimens(text).length === 0 && !nameKey(text).split(' ').some(headingWord);
/** An address, or ways to reach someone with nothing beside them but an address or the laboratory's name. */
export function isContactLine(text: string): boolean {
  if (hasUnreadLetters(text) || otherSpecimens(text).length > 0) return false;
  const rest = text.replace(CONTACT, '|');
  if (rest === text) return isAddress(text.trim());
  return rest.split('|').map((p) => p.replace(/^[\s,;\u2022\u00b7/-]+|[\s,;\u2022\u00b7/-]+$/g, '')).every((p) => !/\p{L}/u.test(p) || isAddress(p) || isOrganisationLine(p));
}
/** The laboratory's own name, by its words alone. */
export const isLaboratoryName = (text: string): boolean => ORGANISATION_TWICE.test(text) && nameable(text);
/** A road or a locality printed beside the page number, without its PIN. */
export const isPlaceName = (text: string): boolean => /\b(?:road|rd|street|marg|lane|nagar|colony|sector|chowk)$/i.test(text) && nameable(text);
/** A line that may be the laboratory's name; the caller also asks where it stands (at the top of the page, over the address or the patient's block, never right over a table). */
export const isOrganisationLine = (text: string): boolean => ORGANISATION.test(text) && nameable(text);

const SIGNATURE = /^\W*end of (?:the )?report\W*$|^(?:consultant |senior |chief |lab )?(?:pathologist|biochemist|(?:lab )?technician)\W*$|^(?:checked|verified|approved) by\W*$/i;
/** "Dr." and a name, with what follows made of qualifications only. */
const QUALIFIED = String.raw`[\s,(]*(?:\b(?:md|mbbs|dnb|dcp|dpb|phd|pathology|pathologist|biochemistry|biochemist|consultant)\b[\s,().]*)`;
// without "checked by" before it, "Dr." and a name is a signature only with a qualification behind it: alone it may be another person's line
const DOCTOR = new RegExp(String.raw`^(?:(?:checked|verified|approved) by\W*dr\.? ([\p{L} .'-]{2,40}?)${QUALIFIED}*|dr\.? ([\p{L} .'-]{2,40}?)${QUALIFIED}+)$`, 'iu');
const ADVICE = /^(?:(?:the patient should|please|kindly) )?(?:consult|see) (?:a|your) (?:doctor|physician)\.?$/i;
/** A signature, the end of the report or the plain advice to see a doctor. */
export function isSignature(text: string): boolean {
  if (hasUnreadLetters(text) || otherSpecimens(text).length > 0) return false;
  const said = DOCTOR.exec(text.trim()), name = said?.[1] ?? said?.[2];
  const words = name === undefined ? [] : nameKey(name).split(' ').filter(Boolean);
  return SIGNATURE.test(text) || ADVICE.test(text) || (words.length > 0 && words.length <= 5 && areNameWords(words));
}
/** A cover's own notice. */
export const isCoverNotice = (text: string): boolean => !hasUnreadLetters(text) && /^(?:strictly )?(?:private and )?confidential(?: medical)?(?: report| document)?$/.test(nameKey(text));
/** Only words that name no specimen although they look like one ("Open 24 Hours": specimen-words.json `ignore`). */
export const isIgnoredPhrase = (text: string): boolean => !hasUnreadLetters(text) && IGNORED.has(nameKey(text));
/** A heading that says which tests follow: more than "Report" or "Test results", which any page may carry. */
export const namesTests = (text: string): boolean => isKnownHeading(text) && !/^(?:(?:test|tests|report|reports|laboratory|investigation|investigations|result|results|summary|and|of|page|annual|health|check|checkup) ?)+$/.test(nameKey(text));

// ---------- the sample
/** A sample is blood only when what names it is made of these words and nothing else. */
const BLOOD_SAMPLE = new Set('whole blood serum plasma edta fluoride sodium citrate heparin venous fasting random and'.split(' '));
/**
 * The words of the standard sentences that mention a sample and name none ("Results relate only to the sample received."). None of them says what a sample is made of, so a
 * sentence made of these, and of the blood words, cannot say it is something else. A noun for anything a body gives is never added.
 */
const SENTENCE_WORDS = new Set(('results result test tests relate relates related relating pertain pertains pertaining only to the a an this these that our your sample samples specimen specimens material materials s ' +
  'received receipt receiving collected collection processed processing tested testing analysed analyzed submitted provided reported examined by at in on of for with is are was were be been being has have had and or not no ' +
  'will shall may can must should if as above mentioned stated information laboratory lab labs centre center home visit time date quality condition integrity stability transport storage temperature handling timing ' +
  'notes note apply applies vary varies depend depends dependent upon outside inside good adequate proper properly improper conditions please kindly send repeat fresh unexpected patient client us we you it its ' +
  'accepted rejected disposed discarded retained after before days report reports confidential post prandial').split(' '));
const SAMPLE = '(?:(?:type|nature|source|kind) of (?:the )?(?:sample|specimen|material)|(?:sample|specimen|material)s?(?:\\(s\\))?(?: (?:type|name|nature|source))?)';
/** With a separator it names a sample wherever it stands. */
const SAMPLE_LABELLED = new RegExp(`\\b${SAMPLE}\\s*[:=;|(\\u2013\\u2014-](?!s\\))`, 'i');
const SAMPLE_AT_START = new RegExp(`^${SAMPLE}\\b(?!['\\u2019])`, 'i');
const SAMPLE_WORD = /\b(?:sample|specimen|material)s?\b/i;
/** A laboratory or a road called "Sample ..." is no sample. */
const SAMPLE_IN_A_NAME = /\b(?:Sample|Specimen) (?:[A-Z]\w+ ){0,2}(?:Labs?|Laboratory|Road|Street|Diagnostics)\b/g;
/** After these the line says when or under what number, not what the sample is. */
const NOT_THE_SAMPLE = /^(?:(?:date|time|id|no|number|code|barcode|collected|collection|received|drawn|taken|registered|registration|reported)\b[\s.:=#&/-]*)+(?:(?:on|at)\b[\s:-]*)?/i;
const NEXT_LABEL = /\s(?:patient|name|age|sex|gender|ref\.?|referred|report|collected|received|reported|registered|printed|date|uhid|page)\b[^:]{0,15}:.*$|\s*\|.*$/i;

const MONTH_NAME = '(?:jan|feb|mar|apr|may|june?|july?|aug|sep|sept|oct|nov|dec|january|february|march|april|august|september|october|november|december)';
const ONE_DATE = `(?:\\d{1,4}[-/.]\\d{1,2}[-/.]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?[- /]?${MONTH_NAME}[-, /]*\\d{2,4}|${MONTH_NAME} \\d{1,2},? \\d{4})`;
const ONE_TIME = '(?:\\d{1,2}[:.]\\d{2}(?::\\d{2})?(?: ?(?:am|pm|hrs|hours|ist))*)';
const AFTER_WHEN = new RegExp(`^(?:$|${ONE_DATE}(?:(?:\\s*[,|/-]?\\s*(?:at |time ?:? ?)?|T)${ONE_TIME})?|${ONE_TIME}|(?:(?!(?:${MONTH_NAME}|old|last|prev|year|week|day)(?![a-z]))[a-z]{1,4}[ /-]?)?\\d[\\w/-]*)\\.?$`, 'i');
/** STORY-124: how a sample was kept says nothing of what it is. */
const KEPT_AT = /^temperature\s*[:-]?\s*(?:maintained|ambient|room temperature|refrigerated|frozen|cold|ok|normal)\.?$/i;
/** What stands behind a sample label is blood, or a date or a number. */
function labelSaysBlood(said: string, needsValue: boolean): boolean {
  said = said.replace(/^[\s:=;|(\u2013\u2014-]+/, '').replace(NEXT_LABEL, '').trim();
  if (KEPT_AT.test(said)) return true;
  const after = NOT_THE_SAMPLE.exec(said);
  // a date, a time or a number with a digit in it
  // one date, one time, the two together, or one number: nothing after it
  if (after !== null) return AFTER_WHEN.test(said.slice(after[0].length).trim());
  said = said.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
  return said === '' ? !needsValue : said.split(' ').every((w) => BLOOD_SAMPLE.has(w));
}

/** A clause of running words that mentions a sample says nothing of another one. */
function sentenceNamesNone(clause: string): boolean {
  // "collected at <a place>": the place is not the sample, unless the words go on to say what it was
  const placed = clause.replace(/\b(collected|received|processed|drawn) at\b.*$/i, (all, verb: string) =>
    (/\b(?:from|of|is|was|are|were)\b/i.test(all) || WHEN.test(all) || otherSpecimens(all).length > 0 || nameKey(all.slice(verb.length)).split(' ').some(headingWord) ? all : verb));
  const words = nameKey(placed).split(' ').filter(Boolean);
  // a line that stops at "the sample was" goes on where it cannot be read
  if (/^(?:is|was|are|were|of|a|an|the)$/.test(words.at(-1) ?? '')) return false;
  // "the sample was not blood", and the head of a specimen column
  if (words.some((w) => w === 'not' || w === 'no') && words.some((w) => w !== 'and' && BLOOD_SAMPLE.has(w) && w !== 'fasting' && w !== 'random')) return false;
  if (words.length > 1 && words.every((w) => COLUMN_WORDS.has(w) || SAMPLE_WORD.test(w))) return false;
  // a year or a numbered visit is no part of a standard sentence
  if (words.some((w, i) => /^(?:19|20)\d\d$/.test(w) || (w === 'visit' && /^\d+$/.test(words[i + 1] ?? '')))) return false;
  return words.every((w) => SENTENCE_WORDS.has(w) || BLOOD_SAMPLE.has(w) || /^\d+$/.test(w));
}

/** True when this line or cell names a sample that is not read as blood, serum or plasma, or speaks of one in words that are not the standard ones. */
function namesUnknownSample(text: string): boolean {
  const line = text.replace(SAMPLE_IN_A_NAME, ' ');
  if (!SAMPLE_WORD.test(line)) return false;
  const labelled = SAMPLE_LABELLED.exec(line);
  if (labelled !== null && !labelSaysBlood(line.slice(labelled.index + labelled[0].length), true)) return true;
  return line.split(/[.;!?|](?=\s|$)/).some((clause) => {
    if (!SAMPLE_WORD.test(clause) || SAMPLE_LABELLED.test(clause)) return false;
    const at = SAMPLE_AT_START.exec(clause.trim());
    if (at !== null && labelSaysBlood(clause.trim().slice(at[0].length), false)) return false;
    return !isOrdinaryLine(clause) && !sentenceNamesNone(clause);
  });
}

/** What may stand beside a sample label on its line, each known on its own. */
const besideASample = (part: string, alsoKnown: (p: string) => boolean): boolean => {
  const said = part.replace(/^[\s,;:|(\u2013\u2014-]+|[\s,;:|(\u2013\u2014-]+$/g, '');
  return said === '' || isKnownHeading(said) || isColumnLine(said) || isOrdinaryLine(said) || isMethodLine(said) || isSignature(said) || alsoKnown(said);
};
/** A label that says blood, a date or a number, with everything before it and behind its value known too. */
function isSampleLabel(text: string, alsoKnown: (p: string) => boolean): boolean {
  const at = SAMPLE_AT_START.exec(text) ?? SAMPLE_LABELLED.exec(text);
  if (at === null) return false;
  // trimmed as labelSaysBlood trims it: "Sample Date:" is no second label
  const after = text.slice(at.index + at[0].length).replace(/^[\s:=;|(\u2013\u2014-]+/, '');
  return labelSaysBlood(after, false) && besideASample(text.slice(0, at.index), alsoKnown) && besideASample(NEXT_LABEL.exec(after)?.[0] ?? '', alsoKnown);
}
/**
 * A line about the sample that may stand above a table: a label that says blood, a date or a number, or a whole standard sentence. A few words such as "Repeat sample" are
 * a heading, not a sentence. EVERY sentence and cell of the line must be known; `alsoKnown` is what the caller knows of one that is not about a sample (the patient's block).
 */
export function isKnownSampleLine(text: string, alsoKnown: (part: string) => boolean = () => false): boolean {
  if (!SAMPLE_WORD.test(text) || hasUnreadLetters(text) || namesUnknownSample(text) || otherSpecimens(text).length > 0) return false;
  if (isSampleLabel(text, alsoKnown)) return true;
  const parts = text.split(/[.;!?|](?=\s|$)/).map((p) => p.trim()).filter((p) => p !== '');
  return parts.every((p) => (SAMPLE_WORD.test(p) ? isSampleLabel(p, alsoKnown) || isOrdinaryLine(p) || sentenceNamesNone(p) : besideASample(p, alsoKnown)))
    && nameKey(text).split(' ').length >= 5 && !/\b(?:repeat|fresh)\b/i.test(text);
}
/** A sample line that says blood, serum or plasma, not only a date or a number. */
export const saysBloodSample = (text: string, alsoKnown?: (part: string) => boolean): boolean => isKnownSampleLine(text, alsoKnown) && /\b(?:blood|serum|plasma|edta|fluoride)\b/i.test(text);

/** True when any line or cell of the file names a sample that is not known to be blood: then nothing in the file is accepted (a sample named on a later page speaks of the earlier ones too). */
export function namesAnotherSample(lines: readonly string[]): boolean {
  return lines.some((line) => namesUnknownSample(line.replace(/\s+/g, ' ').trim()));
}

// ---------- a sample named by another label, or by the material alone
/** A label about the material, at the start of a line or cell (a reference's "source:" further in is not one). */
const MATERIAL_LABEL = new RegExp('(?:^|[,;|]\\s*)(?:(?:sample|specimen|material|collection|body) )?(?:(?:source|fluid|site)(?: (?:type|name))?(?: of (?:the )?(?:sample|specimen|material|fluid|collection))?'
  + '|(?:type|nature|source|kind|site) of (?:the )?(?:body )?(?:sample|specimen|material|fluid|collection))\\s*[:=|(\\u2013\\u2014-]', 'i');
const materialWords = [...specimenWords.specimens.flatMap((s) => s.words), ...specimenWords.aloneWords].map(nameKey).sort((a, b) => b.length - a.length);
/** The whole line is made of the specimen list's words and its `aloneWords` ("Pleural Fluid", "CSF", "Bile"): no heading says more, so the file holds. Running text that mentions one does not count. */
function isMaterialAlone(line: string): boolean {
  let rest = ` ${nameKey(line)} `;
  if (rest.trim() === '' || IGNORED.has(rest.trim())) return false;
  for (const w of materialWords) rest = rest.split(` ${w} `).join(' ');
  return rest.trim() === '';
}
/** True when a line labelled as source, fluid, site or type of material does not say blood, or a line is a body material and nothing else: then nothing in the file is accepted. */
export function namesAnotherMaterial(lines: readonly string[]): boolean {
  return lines.some((raw) => {
    const line = raw.replace(/\s+/g, ' ').trim();
    const label = MATERIAL_LABEL.exec(line);
    return isMaterialAlone(line) || (label !== null && !labelSaysBlood(line.slice(label.index + label[0].length), true));
  });
}

// ---------- the ordinary lines of a report
// Closed, whole-line forms: a line is one of these or it is not, so a word more ("Previous Final Report") leaves it unknown. None names a sample, a person, a period or a date.
// HOW OFTEN AND HOW EXACTLY LABS PRINT THEM IS UNVERIFIED: the fixtures print none of them and the public sample reports could not be opened from the build session.
const ORDINARY: readonly RegExp[] = [
  /^final(?: test| lab| laboratory)? report$/i,
  /^(?:report )?status ?: ?final$/i,
  /^(?:an? )?(?:nabl|cap) ?-? ?accredited(?: lab| laboratory)?$/i,
  /^(?:an? )?iso \d{4,5}(?: ?: ?\d{4})? certified(?: lab| laboratory)?$/i,
  /^this is an? (?:computer|electronically|system)[ -]generated report\.?$/i,
  /^partial reproduction of this report is not permitted\.?$/i,
  /^(?:kindly|please) correlate clinically\.?$/i,
  // about the state of a sample, never about what it is
  /^(?:ha?emolys[ei]d|lip[a]?emic|icteric|clotted)(?: (?:or|and) (?:ha?emolys[ei]d|lip[a]?emic|icteric|clotted))? samples? (?:may|can) (?:affect|interfere with) (?:the )?(?:test )?results?\.?$/i,
];
export const isOrdinaryLine = (text: string): boolean => ORDINARY.some((form) => form.test(text.trim()));
// The plain titles of a report: a closed list of WHOLE lines, asked only above the first table of a page. They end no hold and say nothing of the sample, which holds by its own line.
// Every form is written out: nothing is combined, so nothing that nobody reviewed is known (security and clinical, 25 Dec 2026).
const REPORT_TITLES = new Set([
  'lab report',
  'diagnostic report',
  'medical report',
  'patient report',
  'lab test report',
  'medical test report',
  'diagnostic test report',
  'diagnostics report',
  'diagnostic lab report',
  'medical lab report',
  'medical laboratory report',
  'clinical laboratory report',
  'pathology lab report',
  'lab investigation report',
  'health check-up report',
  'lab results',
  'laboratory medicine',
  'department of laboratory medicine',
]);
export const isReportTitle = (text: string): boolean => REPORT_TITLES.has(text.trim().toLowerCase());

// A method line: the words of an assay and nothing else. Without the label "Method:" it must carry a word that only a method has, and none that can be half of a test's name
// ("Direct", "Calculated", "Free").
const METHOD_MORE = /^(?:direct|indirect|calculated|end|point|kinetic|rate|uv|flow|method|assay|sandwich|competitive|modified|ion|selective|electrode)$/;
export function isMethodLine(text: string): boolean {
  if (hasUnreadLetters(text)) return false;
  const labelled = /^\(?\s*method(?:ology)?\s*[:-]/i.test(text);
  const words = nameKey(labelled ? text.replace(/^\(?\s*method(?:ology)?\s*[:-]/i, '') : text).split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 8) return false;
  return labelled ? words.every((w) => METHOD_ONLY.test(w) || METHOD_MORE.test(w)) : words.some((w) => METHOD_ONLY.test(w)) && words.every((w) => METHOD_ONLY.test(w) || /^(?:end|point|method|assay|uv)$/.test(w));
}
// STORY-124: whatever reagent or instrument stands behind the label "Method:" or "Machine:", the line speaks of the assay. It is known unless it also dates, repeats, or names a material, a person, a result or
// a control. The label must open the line, and the caller asks for ONE cell: what a column gap sets apart is read on its own.
const METHOD_LABEL = /^\(?\s*(?:method(?:ology)?(?: name| used)?|machine|instrument|equipment|analy[sz]er|kit)\s*[:\u2013-]\s*(?=\S)/i;
/** A title before a name: the "MS" of "LC-MS/MS" is a spectrometer. */
const PERSON_TITLE = /\b(?:mr|mrs|smt|shri|kumari|master)\b|\bms\b\.?(?= \p{L})|\b[sdw]\/o\b/iu;
const NOT_OF_A_METHOD = /\b(?:qc|controls?|duplicate|repeat(?:ed)?|copy|patient|results?|reports?|values?|sample|specimen|history|historical|archived?|another|other|external|internal|visit|trial)\b/i;
export function isLabelledMethod(text: string): boolean {
  const said = text.replace(METHOD_LABEL, '');
  return said !== text && text.length <= 120 && /\p{L}{2}/u.test(said) && !/[:=|]/.test(said) && !WHEN.test(said) && !YEAR.test(said) && !PERSON_TITLE.test(said) && !NOT_OF_A_METHOD.test(said)
    && otherSpecimens(said).length === 0 && !namesMaterial(said) && !hasUnreadLetters(said.replace(/\p{Script=Greek}/gu, ''));
}

// ---------- STORY-124: the heading of one test ("Creatinine - Serum"), and the explanation printed under a result
const YEAR = /(?<!\d)(?:19|20)\d\d(?!\d)/;
const STATED_SAMPLE = new Set('whole blood serum plasma edta fluoride citrate citrated heparin venous'.split(' '));
/** "<name> - Serum", "<name> (Plasma)": the name and the sample behind it. `blood` is false when the sample behind it is another one ("... - Urine"). Null for any other line. */
export function testHeading(text: string): { name: string; sample: string; blood: boolean } | null {
  const line = text.replace(/\s+/g, ' ').trim();
  const m = line.length > 90 || hasUnreadLetters(line) ? null : /^(.*[\p{L}\p{N})])\s*(?:[,:(\u2013\u2014]|\s-|-\s)\s*([a-z][a-z /&]*?)\s*\)?$/iu.exec(line);
  if (m === null) return null;
  const name = m[1]!, sample = m[2]!;
  const words = nameKey(sample).split(' ');
  if (words.every((w) => STATED_SAMPLE.has(w)) && words.some((w) => /^(?:blood|serum|plasma)$/.test(w))) return otherSpecimens(name).length > 0 ? null : { name, sample, blood: true };
  return isMaterialAlone(sample) ? { name, sample, blood: false } : null;
}
/** Words that say more than the name of a test: no heading or explanation that carries one is known. */
const MORE_THAN_A_TEST = /\b(?:visit|donor|recipient|mother|father|husband|wife|son|daughter|sister|brother|twin|another|second|first|third|external|internal|historical|archived?|baseline|follow[ -]?up|pre|post|trial|example|specimen|sample|results?|reports?)\b/i;
/** The name of a heading holds nothing that dates, repeats or speaks of a person, a control or another paper. */
export const isPlainTestName = (name: string): boolean => !WHEN.test(name) && !YEAR.test(name) && !NEVER_IN_A_NAME.test(name) && !MORE_THAN_A_TEST.test(name) && !namesMaterial(name);

/** The line that opens an explanation, alone or with its first words behind a colon. A closed list. */
const OPENS = /^(?:(?:clinical |test )?(?:interpretations?|comments?|significance|utility|uses?|information|notes?|remarks?)|limitations?|(?:increased|decreased|elevated|raised|high|low|reduced)(?: levels?| values?)?(?: (?:in|are seen in|may be seen in))?|causes)\s*(?:[:.\u2013-]+(?:\s|$)|$)/i;
const SENTENCE = /\b(?:is|are|the|of|in|by|a|an|and|or|with|for|to|may|can|be|from|this|it|as)\b/;
/** What an explanation can say about the results BELOW it, or about whose and of when they are. Durations ("3 months") are not among them. */
const SAYS_MORE = /\b(?:previous|prev|prior|earlier|last|old|yesterday|below|following|follows|next|under|overleaf|page|visit|donor|recipient|repeat(?:ed)?|duplicate|archived|historical|baseline|qc|patient|mother'?s|father'?s|husband|wife|daughter|sister|brother|twin|another person|january|february|march|april|june|july|august|september|october|november|december)\b|\b(?:test|these|above|her|his) (?:results?|values?) (?:are|were|is|was) (?:of|from|for)\b|(?<!\b(?:good|fair|poor|excellent|glyca?emic) )\bcontrols?\b/i;
/** Security M2 (1 Jan 2027): a sentence or a note on the patient's own page that speaks of OTHER results: it points to the ones below, or says they are older, or whose, or of what they are. */
const RESULT = 'results?|values?|readings?|figures?|numbers?|tables?|tests?|levels?', OLDER = 'previous|prev|prior|earlier|last|past|old|older|former';
const WHOSE = "controls?|wife|husband|spouse|partner|son|daughter|mother|father|sister|brother|twin|child|baby|relative|donor|recipient|(?:another|other|different) (?:person|patient|man|woman|sample|specimen)|urine|csf|stool|saliva";
const both = (a: string, b: string): RegExp => new RegExp(`\\b(?:${a})\\b.*\\b(?:${b})\\b|\\b(?:${b})\\b.*\\b(?:${a})\\b`, 'i');
const POINTS_DOWN = both(RESULT, 'below|beneath|underneath|overleaf|next|following|as follows|this table|by hand'), OF_AN_OLDER = both(`${OLDER}`, `${RESULT}|visits?|samples?|reports?|records?`), OF_ANOTHER = both(WHOSE, RESULT);
export const speaksOfOtherResults = (text: string): boolean => POINTS_DOWN.test(text) || OF_AN_OLDER.test(text) || OF_ANOTHER.test(text);
const DATED = /\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}/;
/** Running text: four words or more in small letters and a word that only a sentence has. */
export const isRunningText = (text: string): boolean => (text.match(/(?<![\p{L}])\p{Ll}{2,}/gu)?.length ?? 0) >= 4 && SENTENCE.test(text);
/** A line that labels a sample: "Sample Type: ...". */
export const labelsSample = (text: string): boolean => SAMPLE_LABELLED.test(text);
/**
 * A line of an explanation: one that opens it, or running text (four words or more in small letters and a word that only a sentence has). `inside` (the line follows another one of the same
 * explanation, set tight under it in the same size) also takes a short item of a list. It is asked only between a result and the next test's own heading, and it frees nothing but the rows under
 * THAT heading. What dates, repeats or names a person, a sample label, a control or the results below is never one.
 */
export function isExplanation(text: string, inside = false, stated = false): boolean {
  const line = text.replace(/\s+/g, ' ').trim();
  const small = line.match(/(?<![\p{L}])\p{Ll}{2,}/gu)?.length ?? 0;
  if (stated && speaksOfOtherResults(line)) return false;
  // on a page that prints its own patient and blood sample above the table, other running text is an explanation, whatever it is about
  if (stated && small >= 4 && SENTENCE.test(line) && !SAMPLE_LABELLED.test(line)) return true;
  if (SAYS_MORE.test(line) || PERSON_TITLE.test(line) || YEAR.test(line) || DATED.test(line) || (stated ? SAMPLE_LABELLED : SAMPLE_WORD).test(line) || hasUnreadLetters(line.replace(/\p{Script=Greek}/gu, ''))) return false;
  if (OPENS.test(line)) return true;
  if (small >= 4 && SENTENCE.test(line)) return true;
  // a list item or the end of a sentence: never capitals only, and never words that all start with a capital (a name, a section)
  return inside && !/:\s*$/.test(line) && (small >= 1 || /^(?:[\u2022\u00b7*-]|\(?\d{1,2}[.)])\s*\p{L}/u.test(line));
}
