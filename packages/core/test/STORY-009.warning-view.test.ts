import { describe, expect, it } from 'vitest';
import { matchesOf, pickWarning, trashDeleteDay, warningView, type Match } from '../src/extraction/duplicates.ts';

const m = (o: Partial<Match>): Match => ({ documentId: 'd1', profileId: 'p1', docDate: '2026-06-14', savedOn: '2026-06-15', inTrash: false, deletedAt: null, ...o });
const names = (id: string) => ({ p1: 'Asha', p2: 'Ravi' } as Record<string, string>)[id] ?? '';

describe('STORY-009 AC3 AC4 the warning that wins and its words', () => {
  it('STORY-009 AC3 the same file for the chosen person wins over another person and the Trash', () => {
    const r = pickWarning([m({ documentId: 'a', profileId: 'p2' }), m({ documentId: 'b', profileId: 'p1', inTrash: true, deletedAt: '2026-12-13T00:00:00Z' }), m({ documentId: 'c', profileId: 'p1' })], { chosenProfileId: 'p1', knownProfileIds: ['p1', 'p2'] });
    expect(r.kind).toBe('same'); expect(r.match?.documentId).toBe('c');
  });
  it('STORY-009 AC4 another person is named, a person not in the list is nameless, and the Trash comes last', () => {
    expect(pickWarning([m({ profileId: 'p2' })], { chosenProfileId: 'p1', knownProfileIds: ['p1', 'p2'] }).kind).toBe('other');
    expect(pickWarning([m({ profileId: 'p9' })], { chosenProfileId: 'p1', knownProfileIds: ['p1', 'p2'] }).kind).toBe('family');
    expect(pickWarning([m({ inTrash: true, deletedAt: '2026-12-13T00:00:00Z' })], { chosenProfileId: 'p1', knownProfileIds: ['p1'] }).kind).toBe('trash');
    expect(pickWarning([], { chosenProfileId: 'p1', knownProfileIds: ['p1'] }).kind).toBe('none');
  });
  it('STORY-009 AC4 a Trash date is the move plus 30 days, as a day in India', () => {
    expect(trashDeleteDay('2026-12-13T10:00:00Z')).toBe('2027-01-12');
    expect(trashDeleteDay(null)).toBeNull();
    expect(trashDeleteDay('not a date')).toBeNull();
  });
  it('STORY-009 AC3 the date is the date of report, or the day it was added; "Save for" is for another person only', () => {
    const own = warningView(pickWarning([m({})], { chosenProfileId: 'p1', knownProfileIds: ['p1'] }), { chosenProfileId: 'p1', nameOf: names });
    expect(own).toMatchObject({ id: 'same', key: 'same', name: 'Asha', date: '2026-06-14', forOther: false });
    const added = warningView(pickWarning([m({ docDate: null })], { chosenProfileId: 'p1', knownProfileIds: ['p1'] }), { chosenProfileId: 'p1', nameOf: names });
    expect(added).toMatchObject({ key: 'sameAdded', date: '2026-06-15' });
    const other = warningView(pickWarning([m({ profileId: 'p2' })], { chosenProfileId: 'p1', knownProfileIds: ['p1', 'p2'] }), { chosenProfileId: 'p1', nameOf: names });
    expect(other).toMatchObject({ id: 'other', name: 'Ravi', forOther: true });
    expect(warningView({ kind: 'none' }, { chosenProfileId: 'p1', nameOf: names })).toBeNull();
  });
  it('STORY-009 AC2 an answer that is not the promised shape is a failed check, never "no match"', () => {
    expect(matchesOf({})).toEqual({ ok: false });
    expect(matchesOf(null)).toEqual({ ok: false });
    expect(matchesOf({ matches: [] })).toEqual({ ok: true, matches: [] });
    expect(matchesOf({ matches: [{ document_id: 'd', profile_id: 'p', doc_date: null, saved_on: '2026-12-01', in_trash: true, deleted_at: '2026-12-13T00:00:00Z' }, { junk: 1 }] })).toEqual({ ok: true, matches: [{ documentId: 'd', profileId: 'p', docDate: null, savedOn: '2026-12-01', inTrash: true, deletedAt: '2026-12-13T00:00:00Z' }] });
  });
});
