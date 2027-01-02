// STORY-125, ADR-014: the form of a test that is not in the dictionary: name, value, unit and range as the paper prints them. Pure: no I/O, nothing logged, a refusal carries words of a closed
// set and never what was typed. Nothing is converted and no test is ever chosen for the person.
import { getMarker, markerDictionary } from '../markers/index.ts';
import { isTextResult, parseRange, ungrouped } from '../extraction/parse.ts';
import { isPlainNumber } from '../extraction/units.ts';
import { withoutUnseen } from '../extraction/unseen.ts';
import { ownNameKey, ownTestKey, ownUnitKey, withSample } from '../insights/own-tests.ts';
import { cleanTyped } from './answer.ts';
import { printedRow } from './printed-row.ts';
import config from './review-config.json' with { type: 'json' };

/** The bounds of the database's own checks. */
export const OWN_NAME_MAX = 100;
export const OWN_UNIT_MAX = 50;
export const OWN_RANGE_MAX = 200;
const MAX_ABS = 1e15;

/** What is typed. `value` holds its sign, if any ("<0.5"); `unit` and `range` may be empty. */
export interface OwnTestFields { name: string; value: string; unit: string; range: string }
/** What a value holds now: its limits are kept when the printed range was not touched, and a save that changes nothing is found. */
export interface OwnTestNow { ownTestName?: string | null; printedName?: string | null; /** The whole line: it gives the name of a row that was stored before names were (STORY-124). */ rawText?: string; printedSample?: string | null; valueOriginal: string | null; unitOriginal: string | null; refRangeText: string | null; refLow: number | null; refHigh: number | null }

export interface OwnTestBody { p_own_test_name: string; p_value_original: string; p_unit_original: string; p_ref_range_text: string | null; p_ref_low: number | null; p_ref_high: number | null }
/** One word per field. `nothing`: no field differs from what is stored. */
export interface OwnTestIssues { name?: 'missing' | 'long'; value?: 'missing' | 'number'; unit?: 'long' | 'number'; range?: 'long' | 'reversed'; nothing?: true }
/** `inTrends` false: a result in words is kept and shown with its report, and there is nothing to draw. */
export type OwnTestCheck = { ok: true; body: OwnTestBody; inTrends: boolean } | { ok: false; issues: OwnTestIssues };

/** The name as the paper prints it, without its sample; '' when none was read. */
export const printedNameOf = (v: Pick<OwnTestNow, 'printedName' | 'rawText'> & Partial<Pick<OwnTestNow, 'valueOriginal' | 'unitOriginal' | 'refRangeText'>>): string => withoutUnseen(v.printedName ?? '').trim()
  || withoutUnseen(v.rawText === undefined ? '' : printedRow({ rawText: v.rawText, markerCode: null, valueOriginal: v.valueOriginal ?? null, unitOriginal: v.unitOriginal ?? null, refRangeText: v.refRangeText ?? null }).name ?? '').trim();
const suggested = (name: string, sample: string | null | undefined): string => { const full = withSample(name, sample); return [...full].length <= OWN_NAME_MAX ? full : name; };
/** The form starts with what the paper prints, as far as it was read. A name under a heading or sample line of urine (stool, ...) gets the sample: "Calcium, urine". Show this name on the row: a tick saves it. */
export const ownTestFields = (v: OwnTestNow): OwnTestFields => ({ name: v.ownTestName ?? suggested(printedNameOf(v), v.printedSample), value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '', range: v.refRangeText ?? '' });

/** What a row is called on a screen: the test of the list, the name it was kept under (with its sample), the printed name (with its sample), and the whole line only when no name was read. */
export const nameOfRow = (v: Partial<OwnTestNow> & { markerCode: string | null; rawText: string }): string => (v.markerCode ? getMarker(v.markerCode)?.name : undefined)
  ?? (v.ownTestName ? withSample(v.ownTestName, v.printedSample) : suggested(printedNameOf(v), v.printedSample) || v.rawText);

const tidy = (s: string): string => cleanTyped(s).normalize('NFC').trim();
type Kind = 'number' | 'signed' | 'words' | null;
function kindOf(value: string): Kind {
  const number = (s: string): boolean => {
    const t = ungrouped(s);
    return isPlainNumber(t) && Math.abs(Number(t)) < MAX_ABS && (t.split('.')[1] ?? '').length <= 6;
  };
  if (value.length > config.maxValueChars) return null;
  if (number(value)) return 'number';
  const sign = /^(?:<=|>=|[<>\u2264\u2265]) ?/.exec(value)?.[0];
  if (sign) return number(value.slice(sign.length)) && !value.slice(sign.length).startsWith('-') ? 'signed' : null;
  return isTextResult(value) ? 'words' : null;
}

/** A typed range with the limits the report parser's own rule reads from it. One that was not touched, in a unit that was not touched, keeps the limits it was stored with. */
export function readTypedRange(typed: string, typedUnit: string, now?: Pick<OwnTestNow, 'unitOriginal' | 'refRangeText' | 'refLow' | 'refHigh'>): { ok: true; text: string | null; low: number | null; high: number | null } | { ok: false; issue: 'long' | 'reversed' } {
  const range = tidy(typed); const unit = tidy(typedUnit);
  if ([...range].length > OWN_RANGE_MAX) return { ok: false, issue: 'long' };
  if (range === '') return { ok: true, text: null, low: null, high: null };
  if (now && range === (now.refRangeText ?? '').trim() && unit === (now.unitOriginal ?? '').trim()) return { ok: true, text: range, low: now.refLow, high: now.refHigh };
  const read = parseRange(range, unit === '' ? null : unit);
  // words the parser does not read stay words, with no limits: no High or Low is said
  return read?.reversed ? { ok: false, issue: 'reversed' } : { ok: true, text: range, low: read?.low ?? null, high: read?.high ?? null };
}

/** The body of the save, or what to put right. `now` is the value as it is stored. */
export function validateOwnTest(f: OwnTestFields, now?: OwnTestNow): OwnTestCheck {
  const name = tidy(withoutUnseen(f.name)); const unit = tidy(f.unit); const range = tidy(f.range);
  const value = tidy(f.value);
  const issues: OwnTestIssues = {};
  if (!/\p{L}/u.test(name)) issues.name = 'missing';
  else if ([...name].length > OWN_NAME_MAX) issues.name = 'long';
  const kind = kindOf(value);
  if (value === '') issues.value = 'missing';
  else if (kind === null) issues.value = 'number';
  if ([...unit].length > OWN_UNIT_MAX) issues.unit = 'long';
  else if (isPlainNumber(ungrouped(unit))) issues.unit = 'number';   // the number typed into the wrong field
  const limits = readTypedRange(range, unit, now);
  if (!limits.ok) issues.range = limits.issue;
  if (!limits.ok || Object.keys(issues).length > 0) return { ok: false, issues };
  if (now?.ownTestName && name === now.ownTestName && value === now.valueOriginal && unit === (now.unitOriginal ?? '') && range === (now.refRangeText ?? '')) return { ok: false, issues: { nothing: true } };
  return { ok: true, inTrends: kind !== 'words', body: { p_own_test_name: name, p_value_original: value, p_unit_original: unit, p_ref_range_text: range === '' ? null : range, p_ref_low: limits.low, p_ref_high: limits.high } };
}

export interface OwnTestOption { name: string; unit: string }
/** The own tests THIS PERSON already has (never the family's: a name can itself be private), newest first, one per name and unit; `query` narrows them. Pass the person's chart rows, oldest first or not. */
export function ownTestOptions(rows: ReadonlyArray<{ id: string; own_test_name?: string | null; printed_sample?: string | null; unit_original: string | null; taken_on: string | null }>, query = ''): OwnTestOption[] {
  const q = ownNameKey(query);
  const seen = new Set<string>(); const out: OwnTestOption[] = [];
  const at = (r: { taken_on: string | null }): string => r.taken_on ?? '';
  for (const r of [...rows].sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : a.id < b.id ? 1 : -1))) {
    if (!r.own_test_name) continue;
    const same = ownTestKey(r.own_test_name, r.printed_sample); const name = withSample(r.own_test_name, r.printed_sample);
    const key = `${same.name}\u0000${ownUnitKey(r.unit_original ?? '')}\u0000${same.sample}`;
    if (seen.has(key) || !ownNameKey(name).includes(q)) continue;
    seen.add(key); out.push({ name, unit: r.unit_original ?? '' });
  }
  return out;
}

const KNOWN = new Map<string, { code: string; name: string }[]>();
for (const e of markerDictionary.entries) {
  const x = e as { synonyms?: string[]; abbreviations?: string[] };
  for (const n of new Set([e.name, ...(x.synonyms ?? []), ...(x.abbreviations ?? [])].map(ownNameKey))) if (n !== '') KNOWN.set(n, [...(KNOWN.get(n) ?? []), { code: e.code, name: e.name }]);
}
/** The tests of the list that carry exactly this name, for "This test is in the list" beside the field. Only offered: nothing is chosen, and nothing already saved is re-labelled. */
export const knownTestsNamed = (name: string): { code: string; name: string }[] => KNOWN.get(ownNameKey(name)) ?? [];
