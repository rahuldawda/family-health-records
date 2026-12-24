// S5-A9 (STORY-009 AC1-4 and AC6, STORY-010 AC1, AC2 and AC5): which "already saved" warning to show, and whether two reports hold the same content. Pure: no fetch, timer, storage or logger.
// A hash is health data: nothing here takes one, keeps one, or puts one in a message. The read itself is `find_duplicate_documents` (family-api.ts), which answers ids and dates, never a hash.
import { todayInIndia } from '../age.ts';
import { TRASH_DAYS } from '../trash.ts';

/** One row of the `find_duplicate_documents` answer, as the app reads it. */
export interface Match { documentId: string; profileId: string; docDate: string | null; savedOn: string; inTrash: boolean; deletedAt: string | null }
export type DuplicateCheck = { ok: true; matches: Match[] } | { ok: false };
/** STORY-010: the answer of the same-content check. `ok: false` is "could not check", never "no match". */
export type ContentCheck = { ok: true; match: { lab: string; date: string } | null } | { ok: false };
/** STORY-010: the live saved reports of one person, as the comparison needs them. */
export type ContentRead = { ok: true; reports: ContentKey[] } | { ok: false };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const day = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

/** Reads the answer of the RPC: `{ matches: [...] }`. A row that is not shaped as promised is dropped; an answer that is not an object is a failed check (never "no match"). */
export function matchesOf(json: unknown): DuplicateCheck {
  if (!isRecord(json) || !Array.isArray(json.matches)) return { ok: false };
  const out: Match[] = [];
  for (const r of json.matches) {
    if (!isRecord(r) || typeof r.document_id !== 'string' || typeof r.profile_id !== 'string') continue;
    const savedOn = day(r.saved_on);
    if (savedOn === null) continue;
    out.push({ documentId: r.document_id, profileId: r.profile_id, docDate: day(r.doc_date), savedOn, inTrash: r.in_trash === true, deletedAt: typeof r.deleted_at === 'string' ? r.deleted_at : null });
  }
  return { ok: true, matches: out };
}

export type WarningKind = 'same' | 'other' | 'family' | 'trash' | 'none';
export interface Picked { kind: WarningKind; match?: Match }

/**
 * One warning at a time (contract question 2): the same file for the chosen person; else the same file for another person, or the nameless "family" when that person is not in the list the app holds;
 * else the same file in the Trash; else none. Inside one kind the newest match wins (the RPC answers not-in-Trash first, newest first, so the first of a kind is it).
 * A Trash match for a person the app does not know is shown as "family": a name is never guessed.
 */
export function pickWarning(matches: readonly Match[], o: { chosenProfileId: string; knownProfileIds: readonly string[] }): Picked {
  const known = new Set(o.knownProfileIds);
  const live = matches.filter((m) => !m.inTrash);
  const same = live.find((m) => m.profileId === o.chosenProfileId);
  if (same) return { kind: 'same', match: same };
  const other = live.find((m) => known.has(m.profileId));
  if (other) return { kind: 'other', match: other };
  const stranger = live[0];
  if (stranger) return { kind: 'family', match: stranger };
  const trashed = matches.filter((m) => m.inTrash);
  const bin = trashed.find((m) => known.has(m.profileId)) ?? trashed[0];
  if (!bin) return { kind: 'none' };
  return known.has(bin.profileId) ? { kind: 'trash', match: bin } : { kind: 'family', match: bin };
}

/** The day a report in the Trash is deleted for good: the day it was moved plus 30 days (SC-1), as a day in India. Null when the move date is unknown or unreadable. */
export function trashDeleteDay(deletedAt: string | null): string | null {
  if (deletedAt === null) return null;
  const t = Date.parse(deletedAt);
  if (Number.isNaN(t)) return null;
  return todayInIndia(new Date(t + TRASH_DAYS * 86_400_000));
}

/** Case and spacing removed: "City  Lab" and "city lab" are the same lab. */
export function normaliseLab(s: string): string { return s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim(); }

export interface ContentKey { date: string | null; lab: string | null; values: ReadonlyArray<{ markerCode: string; normalised: number }> }

const sameSet = (a: ContentKey['values'], b: ContentKey['values']): boolean => {
  const keyOf = (v: { markerCode: string; normalised: number }) => `${v.markerCode}\u0000${v.normalised}`;
  const x = [...new Set(a.map(keyOf))].sort(); const y = [...new Set(b.map(keyOf))].sort();
  return x.length === y.length && x.every((k, i) => k === y[i]);
};

/**
 * The same content (STORY-010 AC1, AC2, AC5): the same date of report, the same lab after case and spacing, and the same set of (marker, normalised value) pairs. A report with no date, no lab or no values is never
 * the same as another, so a half-read report is not flagged. A different value anywhere, or one value more or fewer, is not the same.
 */
export function isContentDuplicate(a: ContentKey, b: ContentKey): boolean {
  if (!a.date || !b.date || a.date !== b.date) return false;
  const la = a.lab === null ? '' : normaliseLab(a.lab); const lb = b.lab === null ? '' : normaliseLab(b.lab);
  if (la === '' || lb === '' || la !== lb) return false;
  if (a.values.length === 0 || b.values.length === 0) return false;
  return sameSet(a.values, b.values);
}

/** What a screen needs to write the warning: the element id, the copy key under `upload.repeat.`, the person named, the day to show (a day, 'YYYY-MM-DD'), and whether "Save anyway" is for another person than the chosen one ("Save for Ravi anyway"). */
export interface WarningView { id: 'same' | 'other' | 'family' | 'trash' | 'content'; key: 'same' | 'sameAdded' | 'other' | 'otherAdded' | 'family' | 'trash' | 'trashNoDate' | 'content'; name: string; date: string | null; forOther: boolean; /** The lab as it is stored, for the same-content sentence only. */ lab?: string }

/** The words of one picked warning (contract section 2). The date of a same-file match is its date of report, or, when it has none, the day it was added (question 4). Null when there is nothing to warn about. */
export function warningView(p: Picked, o: { chosenProfileId: string; nameOf: (profileId: string) => string; /** Today as a day in India: a Trash day already past (the purge ran late) is not written, so the sentence never gives a date behind us. */ today?: string }): WarningView | null {
  const m = p.match;
  if (p.kind === 'none' || !m) return null;
  const forOther = m.profileId !== o.chosenProfileId;
  if (p.kind === 'family') return { id: 'family', key: 'family', name: '', date: null, forOther: true };
  if (p.kind === 'trash') { const d0 = trashDeleteDay(m.deletedAt); const d = d0 !== null && o.today !== undefined && d0 < o.today ? null : d0; return { id: 'trash', key: d ? 'trash' : 'trashNoDate', name: o.nameOf(m.profileId), date: d, forOther }; }
  const id = p.kind === 'same' ? 'same' : 'other';
  const added = m.docDate === null;
  return { id, key: added ? (id === 'same' ? 'sameAdded' : 'otherAdded') : id, name: o.nameOf(m.profileId), date: m.docDate ?? m.savedOn, forOther };
}

/** The same-content warning's words (STORY-010 AC4; the comparison is wired to saved reports by S6-A1, the ids and words are fixed here): "A report from City Lab on 14 Jun 2026 with the same values is already saved." */
export function contentWarning(lab: string, date: string): WarningView { return { id: 'content', key: 'content', name: '', date, forOther: false, lab }; }

/** The first of the saved reports (of the chosen person; the caller reads only theirs) with the same content as `candidate`: its lab as stored and its date, for the sentence. Null when there is none (STORY-010 AC1, AC2, AC5). */
export function findContentDuplicate(candidate: ContentKey, saved: readonly ContentKey[]): { lab: string; date: string } | null {
  const hit = saved.find((s) => isContentDuplicate(candidate, s));
  return hit && hit.lab !== null && hit.date !== null ? { lab: hit.lab, date: hit.date } : null;
}
