// S5-A8 (STORY-008 AC3, STORY-011 AC5 to AC7), one copy for web and Android: the state of UP-7 "Check before saving" as plain data and pure functions (STORY-008 AC3, STORY-011 AC5 to AC7). What the suggesters found comes in as `SuggestionInput`; what the person did
// is the form; `valuesOf` is what is saved. Nothing here reads the report text, logs, or keeps a name: the only identity is a profile id.
import { checkDateOfBirth, type DateOfBirthInput } from '../date-of-birth.ts';
import { suggestDocumentType } from './doc-type.ts';
import { suggestMetadata, type PersonProfile } from './metadata.ts';

/** What the suggesters made of the file, as the screen needs it. `type` is null when the suggester failed (nothing is chosen for the person). `namedId` is the one allowed person the report names, or null. */
export interface SuggestionInput { type: string | null; date: string | null; lab: string; doctor: string; namedId: string | null }
export type DateText = DateOfBirthInput;
export interface ReviewForm {
  personId: string;
  typeKey: string | null; typeSuggested: boolean;
  date: DateText; dateSuggested: boolean;
  lab: string; labSuggested: boolean;
  doctor: string; doctorSuggested: boolean;
  namedId: string | null; keptNamed: boolean;
  /** Calm shows the type question only when nothing was found ("other") or the suggester failed. */
  askType: boolean;
}
export type ReasonKey = 'type' | 'date' | 'name';
export type DateIssue = 'day' | 'month' | 'year' | 'not_a_date' | 'future';

export const MAX_TEXT = 200;

/** Whether the user may add a report for this person, and so whether the person is compared with the name on a report and may be named in the banner: not a child waiting for approval, not a profile whose consent was
 * withdrawn, and for a member (`onlyId` set) no one but themselves (security 5 and 6). */
export function mayAddFor(x: { id: string; waiting?: boolean; withdrawn?: boolean }, onlyId: string | null | undefined): boolean {
  return x.waiting !== true && x.withdrawn !== true && (onlyId == null || x.id === onlyId);
}
const EMPTY_DATE: DateText = { day: '', month: '', year: '' };

/** A date-only string 'YYYY-MM-DD' as the three boxes (no Date object, so no time zone can shift the day). */
export function dateText(iso: string | null): DateText {
  const m = typeof iso === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  return m ? { day: String(Number(m[3])), month: String(Number(m[2])), year: m[1]! } : EMPTY_DATE;
}
const isBlank = (d: DateText): boolean => d.day.trim() === '' && d.month.trim() === '' && d.year.trim() === '';
const sameDate = (a: DateText, b: DateText): boolean => a.day === b.day && a.month === b.month && a.year === b.year;

/** A suggested date in the future is treated as not found (contract OPEN-6). */
/** `allowedIds` are the people the user may add for (not a waiting child; for a member only themselves). A named person outside them is never used (security 5 and 6): no banner. */
export function initialForm(personId: string, s: SuggestionInput, today: string, allowedIds?: readonly string[]): ReviewForm {
  const future = typeof s.date === 'string' && s.date > today;
  const date = future ? EMPTY_DATE : dateText(s.date);
  return {
    personId, typeKey: s.type, typeSuggested: s.type !== null,
    date, dateSuggested: !isBlank(date),
    lab: s.lab, labSuggested: s.lab.trim() !== '', doctor: s.doctor, doctorSuggested: s.doctor.trim() !== '',
    namedId: s.namedId !== null && (allowedIds === undefined || allowedIds.includes(s.namedId)) ? s.namedId : null, keptNamed: false,
    askType: s.type === null || s.type === 'other',
  };
}

/** The issue with the typed date, or null when it is empty (allowed) or a real day that is not in the future. The shared date check (FS-1) gives the first problem; its words are the `family.dob.*` strings. */
export function dateIssue(d: DateText, today: string): DateIssue | null {
  if (isBlank(d)) return null;
  const r = checkDateOfBirth(d, today);
  return r.ok ? null : r.error;
}

/** The banner is open when the report names a different allowed person than the one chosen and the person has not said "keep". Picking the named person clears it (OPEN-4). */
export const bannerOpen = (f: ReviewForm): boolean => f.namedId !== null && f.namedId !== f.personId && !f.keptNamed;
export const bannerKept = (f: ReviewForm): boolean => f.namedId !== null && f.namedId !== f.personId && f.keptNamed;

/** The first thing missing, in screen order (type, date, the name question), or null. One reason only. */
export function firstReason(f: ReviewForm, today: string): ReasonKey | null {
  if (f.typeKey === null) return 'type';
  if (dateIssue(f.date, today) !== null) return 'date';
  if (bannerOpen(f)) return 'name';
  return null;
}

export const withPerson = (f: ReviewForm, personId: string): ReviewForm => ({ ...f, personId, keptNamed: false });
export const withType = (f: ReviewForm, typeKey: string): ReviewForm => ({ ...f, typeKey, typeSuggested: false });
export function withDate(f: ReviewForm, date: DateText): ReviewForm { return sameDate(date, f.date) ? f : { ...f, date, dateSuggested: false }; }
export const withLab = (f: ReviewForm, lab: string): ReviewForm => ({ ...f, lab: lab.slice(0, MAX_TEXT), labSuggested: false });
export const withDoctor = (f: ReviewForm, doctor: string): ReviewForm => ({ ...f, doctor: doctor.slice(0, MAX_TEXT), doctorSuggested: false });

/** What is saved. Empty text is null; the date is a date-only string or null. Call only when `firstReason` is null. */
export interface ReviewValues { personId: string; docType: string; docDate: string | null; lab: string | null; doctor: string | null }
/** `labDoctorShown` is false where the screen has no lab or doctor field (Calm): what the person never saw is not saved (team lead decision, security finding 5). */
export function valuesOf(f: ReviewForm, today: string, labDoctorShown = true): ReviewValues {
  const r = isBlank(f.date) ? null : checkDateOfBirth(f.date, today);
  const clean = (s: string): string | null => { const x = s.normalize('NFC').trim(); return x === '' ? null : x; };
  return { personId: f.personId, docType: f.typeKey ?? 'other', docDate: r && r.ok ? r.iso : null, lab: labDoctorShown ? clean(f.lab) : null, doctor: labDoctorShown ? clean(f.doctor) : null };
}

const NOTHING: SuggestionInput = { type: null, date: null, lab: '', doctor: '', namedId: null };

/** `profiles` are only the people the user may add for (the pool is filtered before matching, security 2.6). `today` is 'YYYY-MM-DD' in India. */
export function suggestionsFor(texts: readonly string[], profiles: readonly PersonProfile[], today: string): SuggestionInput {
  try {
    const pages = [...texts];
    const type = suggestDocumentType(pages.join('\n'));
    const meta = suggestMetadata(pages, profiles, profiles.map((x) => x.id), today);
    return { type: type.type, date: meta.date, lab: meta.lab, doctor: meta.doctor, namedId: meta.personId };
  } catch {
    return NOTHING; // the error is dropped: its text may hold a value
  }
}
