// STORY-009 AC-3 and AC-4 (S5-A9): which warning is shown when several saved reports match, what the sentence needs, and the day a report in the Trash is deleted for good (decision: the day it was moved plus 30 days).
//   pickWarning(matches, { chosenProfileId, knownProfileIds }) -> { kind: 'same' | 'other' | 'family' | 'trash' | 'none', match? }     (docs/design/contracts/S5-A9.md question 2)
//   trashDeleteDay(deletedAt: string | null) -> 'YYYY-MM-DD' | null       the moment deleted_at plus 30 x 24 hours, as a calendar day in India (the same clock as daysLeftInTrash)
//   matchesOf(json) -> { ok: true, matches } | { ok: false }               reads the answer of find_duplicate_documents; a surprise is a failed check, never "no match"
// Synthetic people and ids only.
import { describe, expect, it } from 'vitest';
import { daysLeftInTrash } from '../src/trash.ts';
import { matchesOf, pickWarning, trashDeleteDay, type Match } from '../src/extraction/duplicates.ts';

const m = (o: Partial<Match> & { documentId: string; profileId: string }): Match => ({ docDate: '2026-06-14', savedOn: '2026-06-15', inTrash: false, deletedAt: null, ...o });
const KNOWN = ['asha', 'ravi', 'kiran'];
const pick = (matches: Match[], chosen = 'ravi', known: string[] = KNOWN) => pickWarning(matches, { chosenProfileId: chosen, knownProfileIds: known });

describe('STORY-009 AC-3 which warning wins', () => {
  it('STORY-009 AC-3 no match: kind none, no match', () => { expect(pick([])).toEqual({ kind: 'none' }); });
  it('STORY-009 AC-3 matches for the chosen person and another person: the chosen person\'s wins, in any order', () => {
    const a = m({ documentId: 'd1', profileId: 'asha' }); const r = m({ documentId: 'd2', profileId: 'ravi' });
    expect(pick([a, r])).toEqual({ kind: 'same', match: r }); expect(pick([r, a])).toEqual({ kind: 'same', match: r });
  });
  it('STORY-009 AC-3 inside one kind the newest wins: the RPC answers newest first, so the first of the kind is it, and a later one never replaces it', () => {
    const first = m({ documentId: 'new', profileId: 'ravi', docDate: '2026-09-01' }); const second = m({ documentId: 'old', profileId: 'ravi', docDate: '2026-01-01' });
    expect(pick([first, second]).match?.documentId).toBe('new');
    const a1 = m({ documentId: 'a-new', profileId: 'asha' }); const a2 = m({ documentId: 'a-old', profileId: 'asha' });
    expect(pick([a1, a2], 'kiran')).toEqual({ kind: 'other', match: a1 });
  });
  it('STORY-009 AC-3 only another person, who is in the list: kind other, naming that person\'s match', () => {
    const a = m({ documentId: 'd1', profileId: 'asha' });
    expect(pick([a])).toEqual({ kind: 'other', match: a });
  });
  it('STORY-009 AC-3 only a person who is not in the list the app holds: kind family (no name is ever guessed)', () => {
    const x = m({ documentId: 'd1', profileId: 'someone-unseen' });
    expect(pick([x])).toEqual({ kind: 'family', match: x });
    expect(pick([x], 'ravi', [])).toEqual({ kind: 'family', match: x });
  });
  it('STORY-009 AC-3 a person in the list wins over a person who is not', () => {
    const x = m({ documentId: 'd1', profileId: 'someone-unseen' }); const a = m({ documentId: 'd2', profileId: 'asha' });
    expect(pick([x, a])).toEqual({ kind: 'other', match: a });
  });
  it('STORY-009 AC-3 a live match and a Trash match: the live one wins, whatever the chosen person is', () => {
    const live = m({ documentId: 'live', profileId: 'asha' }); const bin = m({ documentId: 'bin', profileId: 'ravi', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' });
    expect(pick([bin, live])).toEqual({ kind: 'other', match: live });
    expect(pick([live, bin]).kind).toBe('other');
  });
  it('STORY-009 AC-3 only a Trash match: kind trash, whether it is the chosen person\'s or another\'s', () => {
    const bin = m({ documentId: 'bin', profileId: 'asha', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' });
    expect(pick([bin])).toEqual({ kind: 'trash', match: bin });
    const mine = m({ documentId: 'bin2', profileId: 'ravi', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' });
    expect(pick([mine])).toEqual({ kind: 'trash', match: mine });
  });
  it('STORY-009 AC-3 a Trash match for a person who is not in the list is the nameless family warning, not a name', () => {
    const bin = m({ documentId: 'bin', profileId: 'unseen', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' });
    expect(pick([bin]).kind).toBe('family');
  });
  it('STORY-009 AC-3 the inputs are not changed', () => {
    const list = [m({ documentId: 'd1', profileId: 'asha' }), m({ documentId: 'd2', profileId: 'ravi' })]; const known = [...KNOWN]; const before = JSON.stringify([list, known]);
    pick(list, 'ravi', known); expect(JSON.stringify([list, known])).toBe(before);
  });
});

describe('STORY-009 AC-3 the day a report in the Trash is deleted for good', () => {
  it('STORY-009 AC-3 deleted_at 13 Dec 2026, mid-morning UTC: 12 Jan 2027', () => {
    expect(trashDeleteDay('2026-12-13T10:00:00+00:00')).toBe('2027-01-12');
    expect(trashDeleteDay('2026-12-13T10:00:00Z')).toBe('2027-01-12');
    expect(trashDeleteDay('2026-12-13T15:30:00+05:30')).toBe('2027-01-12');
  });
  it('STORY-009 AC-3 the late-UTC edge: 20:00 UTC on 13 Dec is already 14 Dec in India, so the 30 days end on 13 Jan 2027 (the same clock as the days left shown in the Trash)', () => {
    expect(trashDeleteDay('2026-12-13T20:00:00+00:00')).toBe('2027-01-13');
    expect(trashDeleteDay('2026-12-13T18:29:59+00:00')).toBe('2027-01-12');
    expect(trashDeleteDay('2026-12-13T18:30:00+00:00')).toBe('2027-01-13');
  });
  it('STORY-009 AC-3 it agrees with daysLeftInTrash: at the stated day\'s start in India one day or less is left, and 30 days after the move none is', () => {
    const moved = '2026-12-13T10:00:00+00:00'; const at30 = new Date(Date.parse(moved) + 30 * 86_400_000);
    expect(daysLeftInTrash(moved, at30)).toBe(0); expect(daysLeftInTrash(moved, new Date(at30.getTime() - 1))).toBe(1);
    expect(trashDeleteDay(moved)).toBe(new Date(at30.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10));
  });
  it('STORY-009 AC-3 the answer does not depend on the machine\'s time zone: the same value under three zones (the CI matrix runs this file with TZ set)', () => {
    const was = process.env.TZ;
    try { for (const tz of ['UTC', 'Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Kiritimati']) { process.env.TZ = tz; expect(trashDeleteDay('2026-12-13T20:00:00+00:00'), tz).toBe('2027-01-13'); expect(trashDeleteDay('2026-12-13T10:00:00+00:00'), tz).toBe('2027-01-12'); } } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  });
  it('STORY-009 AC-3 across a year end and a leap day', () => {
    expect(trashDeleteDay('2026-12-25T10:00:00Z')).toBe('2027-01-24');
    expect(trashDeleteDay('2028-02-01T10:00:00Z')).toBe('2028-03-02');
  });
  it('STORY-009 AC-3 a missing or unreadable date gives null, never a made-up day and never an exception', () => {
    expect(trashDeleteDay(null)).toBeNull(); expect(trashDeleteDay('')).toBeNull(); expect(trashDeleteDay('not a date')).toBeNull();
  });
});

describe('STORY-009 AC-2 AC-3 the answer of the RPC is read strictly', () => {
  const row = { document_id: 'doc-1', profile_id: 'ravi', doc_date: '2026-06-14', saved_on: '2026-06-15', in_trash: false, deleted_at: null };
  it('STORY-009 AC-2 a good answer becomes matches with the sentence\'s inputs: the report date, the day added, the Trash state and date', () => {
    const r = matchesOf({ matches: [row, { ...row, document_id: 'doc-2', doc_date: null, in_trash: true, deleted_at: '2026-12-13T10:00:00+00:00' }] });
    expect(r).toEqual({ ok: true, matches: [
      { documentId: 'doc-1', profileId: 'ravi', docDate: '2026-06-14', savedOn: '2026-06-15', inTrash: false, deletedAt: null },
      { documentId: 'doc-2', profileId: 'ravi', docDate: null, savedOn: '2026-06-15', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' },
    ] });
  });
  it('STORY-009 AC-2 an empty list is a successful check with no match', () => { expect(matchesOf({ matches: [] })).toEqual({ ok: true, matches: [] }); });
  it('STORY-009 AC-2 an answer that is not the promised object is a failed check and never "no match": null, a string, an array, an object without matches, matches that is not a list', () => {
    for (const bad of [null, undefined, 'x', 7, [], {}, { matches: null }, { matches: 'x' }, { matches: {} }, { error: 'x' }]) expect(matchesOf(bad), JSON.stringify(bad)).toEqual({ ok: false });
  });
  it('STORY-009 AC-2 a row that is not shaped as promised is left out, and the others stay', () => {
    const r = matchesOf({ matches: [null, 'x', { document_id: 1, profile_id: 'a', saved_on: '2026-06-15' }, { profile_id: 'a', saved_on: '2026-06-15' }, row] });
    expect(r.ok && r.matches.map((x) => x.documentId)).toEqual(['doc-1']);
  });
  it('STORY-009 AC-2 an extra key in a row (a hash, say) is not carried into the match: only the six fields come out', () => {
    const r = matchesOf({ matches: [{ ...row, sha256: 'f'.repeat(64), lab: 'City Lab' }] });
    expect(r.ok && Object.keys(r.matches[0]!).sort()).toEqual(['deletedAt', 'docDate', 'documentId', 'inTrash', 'profileId', 'savedOn']);
    expect(JSON.stringify(r)).not.toContain('f'.repeat(64));
  });
});
