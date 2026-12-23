// STORY-110 AC16: who holds up the deletion of an owner who looks after people, from what the server returns. Synthetic people only.
import { describe, expect, it } from 'vitest';
import { heldPeople, type FamilyView } from '../src/index.ts';

const person = (id: string, name: string, extra: object = {}) => ({ id, name, age: 70, hasSignIn: false, ...extra });
const fam = (people: ReturnType<typeof person>[]) => ({ people, addedByName: (id: string) => `adder of ${id}` }) as unknown as FamilyView;
const now = new Date('2026-12-23T10:00:00Z');
const gone = (profileId: string, undoUntil: string, canUndo = true) => ({ profileId, canUndo, undoUntil, deleteBy: '', backupsGoneBy: '' });
const invite = (forName: string | null, status: 'open' | 'refused_under_18' = 'open') => ({ id: 'i', role: 'member' as const, forName, expiresOn: '2026-12-30', status });

describe('STORY-110 AC16 heldPeople', () => {
  it('STORY-110 AC16 lists only people without a sign-in, in the family order, a child not approved yet included', () => {
    const out = heldPeople(fam([person('me', 'Owner', { hasSignIn: true, isYou: true }), person('a', 'Nani'), person('b', 'Wani', { waiting: true, age: 8 })]), [], [], now);
    expect(out.map((x) => [x.id, x.waiting, x.addedBy])).toEqual([['a', false, 'adder of a'], ['b', true, 'adder of b']]);
  });
  it('STORY-110 AC16 a withdrawn person stays in place while the undo time has not passed, and is gone after it', () => {
    const people = fam([person('a', 'Nani'), person('b', 'Ajja'), person('c', 'Kiran')]);
    const out = heldPeople(people, [gone('a', '2026-12-24T10:00:00Z'), gone('b', '2026-12-23T09:59:59Z', false)], [], now);
    expect(out.map((x) => x.id)).toEqual(['a', 'c']);
    expect(out[0]!.withdrawal).toEqual({ undoUntil: '2026-12-24T10:00:00Z', canUndo: true });
    expect(out[1]!.withdrawal).toBeNull();
  });
  it('STORY-110 AC16 an open invite marks its person, only when the name points at one person', () => {
    expect(heldPeople(fam([person('a', 'Nani'), person('b', 'Ajja')]), [], [invite('Nani'), invite('Ajja', 'refused_under_18')], now).map((x) => x.invited)).toEqual([true, false]);
    expect(heldPeople(fam([person('a', 'Nani'), person('b', 'Nani')]), [], [invite('Nani')], now).map((x) => x.invited)).toEqual([false, false]);
  });
});
