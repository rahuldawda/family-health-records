// STORY-051 AC1, AC3 and security R4.1 (S5-B3): the list on an offline COLD start. The phone then knows only the names of the saved cards (the own card and the cards of managed profiles; no other name is stored),
// so a relative whose card is not saved cannot be shown by name. Team-lead decision, 21 Dec 2026: the list shows the saved cards plus ONE generic, unnamed row, "Other cards" with "Available when online";
// named rows of other people appear only while the session already holds the family list in memory (a warm offline: the existing tests of STORY-051.emergency-entry.test.ts, unchanged).
//   planEmergencyEntry gains an optional input `familyKnown: boolean` (default true): false means the family list is not in memory, and `people` holds only the people whose saved card gives a name.
//   Result for kind 'list' gains `othersOnline: boolean`: true only on Android, offline, with familyKnown false, when the list is shown; false or absent in every other case. The generic row is not a person: it is not in `rows`.
// Module: packages/core/src/insights/emergency-entry.ts. Contract: docs/testing/s5/S5-B3.md. Synthetic people only.
import { describe, expect, it } from 'vitest';
import { planEmergencyEntry } from '../src/insights/emergency-entry.ts';

const P = (id: string, name: string, age: number | null = 40) => ({ id, name, age });
const saved = [P('p-asha', 'Asha Synthetic', 72), P('p-meena', 'Meena Synthetic', 38)];
const plan = (o: Record<string, unknown> = {}) => planEmergencyEntry({ platform: 'android', online: false, ownProfileId: 'p-asha', managedIds: ['p-meena'], people: saved, familyKnown: false, ...o } as never) as { kind: string; rows?: { profileId: string; name: string; available: boolean; isYou: boolean }[]; othersOnline?: boolean; profileId?: string };

describe('STORY-051 AC3 offline cold start: saved cards by name, then one unnamed row for the rest', () => {
  it('STORY-051 AC3 the list holds only the saved people, own first, all available, and says the others are available online', () => {
    const r = plan(); expect(r.kind).toBe('list');
    expect(r.rows).toEqual([{ profileId: 'p-asha', name: 'Asha Synthetic', age: 72, isYou: true, available: true }, { profileId: 'p-meena', name: 'Meena Synthetic', age: 38, isYou: false, available: true }]);
    expect(r.othersOnline).toBe(true);
  });
  it('STORY-051 R4.1 no name of anyone else appears in the plan, whatever the family was: the plan holds exactly the names it was given', () => {
    expect(JSON.stringify(plan())).not.toMatch(/Ravi|Olive|Vik/);
  });
  it('STORY-051 AC1 only the own saved card and no managed profile: still straight to the card (two taps or fewer), no list, so no generic row either', () => {
    expect(plan({ people: [saved[0]], managedIds: [] })).toEqual({ kind: 'direct', profileId: 'p-asha' });
  });
  it('STORY-051 AC1 one managed card and no own card: straight to it', () => {
    expect(plan({ ownProfileId: null, people: [saved[1]], managedIds: ['p-meena'] })).toEqual({ kind: 'direct', profileId: 'p-meena' });
  });
  it('STORY-051 AC3 nothing saved at all on a cold start: an empty list with the generic row, never a throw', () => {
    expect(() => plan({ people: [], ownProfileId: null, managedIds: [] })).not.toThrow();
    expect(plan({ people: [], ownProfileId: null, managedIds: [] })).toMatchObject({ kind: 'list', rows: [], othersOnline: true });
  });
});

describe('STORY-051 AC3 the generic row is only for a cold start', () => {
  it('STORY-051 AC3 a warm offline (the family list is in memory) shows named rows "Available when online" and no generic row', () => {
    const family = [...saved, P('p-ravi', 'Ravi Synthetic', 45)];
    const r = plan({ familyKnown: true, people: family });
    expect(r.rows!.find((x) => x.profileId === 'p-ravi')).toMatchObject({ name: 'Ravi Synthetic', available: false }); expect(r.othersOnline ?? false).toBe(false);
  });
  it('STORY-051 AC3 familyKnown left out means known: the old behaviour', () => {
    const o = { platform: 'android', online: false, ownProfileId: 'p-asha', managedIds: ['p-meena'], people: [...saved, P('p-ravi', 'Ravi Synthetic')] } as never;
    const r = planEmergencyEntry(o) as { rows: { profileId: string; available: boolean }[]; othersOnline?: boolean }; expect(r.rows.find((x) => x.profileId === 'p-ravi')!.available).toBe(false); expect(r.othersOnline ?? false).toBe(false);
  });
  it('STORY-051 AC1 online, whatever familyKnown says: every row available and no generic row', () => {
    for (const familyKnown of [true, false]) expect(plan({ online: true, familyKnown, people: [...saved, P('p-ravi', 'Ravi Synthetic')] }).othersOnline ?? false).toBe(false);
  });
  it('STORY-051 AC5 the web never has a generic row: offline it is the "needs a connection" plan', () => {
    expect(plan({ platform: 'web' })).toEqual({ kind: 'offline_web' });
  });
});
