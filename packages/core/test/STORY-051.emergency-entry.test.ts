// STORY-051 AC1, AC3, AC4 (S5-B3): which screen the "Emergency card" button opens, and the call link. Module under test: packages/core/src/insights/emergency-entry.ts, exported from @fhr/core.
//   planEmergencyEntry({ platform: 'android' | 'web', online, ownProfileId: string | null, managedIds: string[], people: { id, name, age: number | null }[] })
//     -> { kind: 'offline_web' }                                      the web with no connection: the card needs one (w.emergency.offline)
//      | { kind: 'direct', profileId }                                 exactly ONE card can be opened: the button opens it at once (EC-2, entry "direct"; Back returns to Home)
//      | { kind: 'list', rows: { profileId, name, age, isYou, available }[] }    EC-1, "Whose card?": own person first, the others in the order given
//   `people` is every profile the person can see (every role may view every family member's card). Online (either platform) every row is available. On Android OFFLINE only the own card and
//   the cards of managed profiles are available (STORY-051 AC3, OD-007); the rows of the others stay in the list, unavailable ("Available when online").
//   "Exactly one card can be opened" counts the available ones: a family of one online; offline, only the own saved copy with no managed profile. In every other case, in both looks, the list shows first.
//   callUrl(phone: string): string | null     "tel:" and the characters 0-9 and + of the phone, nothing else (security R7.3); null when there is no digit. The app never asks for CALL_PHONE.
// Synthetic people only. Contract: docs/testing/s5/S5-B3.md.
import { describe, expect, it } from 'vitest';
import { callUrl, planEmergencyEntry } from '../src/insights/emergency-entry.ts';

const P = (id: string, name: string, age: number | null = 40) => ({ id, name, age });
const family = [P('p-ravi', 'Ravi', 45), P('p-asha', 'Asha', 72), P('p-meena', 'Meena', 38)];
const plan = (o: Partial<Parameters<typeof planEmergencyEntry>[0]> = {}) => planEmergencyEntry({ platform: 'android', online: true, ownProfileId: 'p-asha', managedIds: [], people: family, ...o });
const rowsOf = (r: ReturnType<typeof plan>) => { if (r.kind !== 'list') throw new Error(`not a list: ${JSON.stringify(r)}`); return r.rows; };

describe('STORY-051 AC1 the list comes first when more than one card can be opened', () => {
  it('STORY-051 AC1 online with a family: the list, own person first and marked, the others in the given order, all available, with names and ages', () => {
    expect(rowsOf(plan())).toEqual([
      { profileId: 'p-asha', name: 'Asha', age: 72, isYou: true, available: true },
      { profileId: 'p-ravi', name: 'Ravi', age: 45, isYou: false, available: true },
      { profileId: 'p-meena', name: 'Meena', age: 38, isYou: false, available: true },
    ]);
  });
  it('STORY-051 AC1 the same in both looks: the plan does not depend on Standard or Calm', () => {
    expect(plan({ ownProfileId: 'p-meena' }).kind).toBe('list');
  });
  it('STORY-051 AC1 a family of one, online: the card opens straight away', () => {
    expect(plan({ people: [P('p-asha', 'Asha', 72)] })).toEqual({ kind: 'direct', profileId: 'p-asha' });
  });
  it('STORY-051 AC1 a family of one on the web: also direct; a family of three on the web: the list', () => {
    expect(plan({ platform: 'web', people: [P('p-asha', 'Asha')] })).toEqual({ kind: 'direct', profileId: 'p-asha' });
    expect(plan({ platform: 'web' }).kind).toBe('list');
  });
  it('STORY-051 AC1 a person with managed profiles and a family of one more is a list (two cards)', () => {
    expect(plan({ people: [P('p-asha', 'Asha'), P('p-ravi', 'Ravi')], managedIds: ['p-ravi'] }).kind).toBe('list');
  });
  it('STORY-051 AC1 a person who has no profile of their own (own is null) and sees one other card: that card opens directly', () => {
    expect(plan({ ownProfileId: null, people: [P('p-ravi', 'Ravi')] })).toEqual({ kind: 'direct', profileId: 'p-ravi' });
  });
  it('STORY-051 AC1 nobody to show: an empty list, never a throw', () => {
    expect(() => plan({ people: [], ownProfileId: null })).not.toThrow();
    expect(plan({ people: [], ownProfileId: null })).toEqual({ kind: 'list', rows: [] });
  });
});

describe('STORY-051 AC3 offline on Android: own and managed cards only; the rest "Available when online"', () => {
  it('STORY-051 AC3 offline with only the own saved copy and no managed profile, in a family of three: the card opens straight away', () => {
    expect(plan({ online: false })).toEqual({ kind: 'direct', profileId: 'p-asha' });
  });
  it('STORY-051 AC3 offline with a managed profile: the list, own and managed available, the third person not', () => {
    const rows = rowsOf(plan({ online: false, managedIds: ['p-meena'] }));
    expect(rows.map((r) => [r.profileId, r.available])).toEqual([['p-asha', true], ['p-ravi', false], ['p-meena', true]]);
    expect(rows[0]!.isYou).toBe(true);
  });
  it('STORY-051 AC3 a card of a person who is not managed is never available offline, whoever they are', () => {
    const rows = rowsOf(plan({ online: false, managedIds: ['p-meena', 'p-ravi'] }));
    expect(rows.find((r) => r.profileId === 'p-ravi')!.available).toBe(true);
    const only = rowsOf(plan({ online: false, ownProfileId: 'p-ravi', managedIds: ['p-asha'] }));
    expect(only.find((r) => r.profileId === 'p-meena')).toMatchObject({ available: false });
  });
  it('STORY-051 AC3 offline, the managed ids that are not in the list of people add no row', () => {
    expect(rowsOf(plan({ online: false, managedIds: ['p-unknown', 'p-ravi'] })).map((r) => r.profileId).sort()).toEqual(['p-asha', 'p-meena', 'p-ravi']);
  });
  it('STORY-051 AC3 offline, the own card is available even when it is not saved yet (the screen then says so)', () => {
    expect(rowsOf(plan({ online: false, managedIds: ['p-ravi'] }))[0]).toMatchObject({ profileId: 'p-asha', available: true });
  });
  it('STORY-051 AC3 offline with only managed profiles and no own profile: one managed profile opens directly, two make a list', () => {
    expect(plan({ online: false, ownProfileId: null, managedIds: ['p-ravi'] })).toEqual({ kind: 'direct', profileId: 'p-ravi' });
    expect(plan({ online: false, ownProfileId: null, managedIds: ['p-ravi', 'p-meena'] }).kind).toBe('list');
  });
});

describe('STORY-051 AC5 the web has no offline copy', () => {
  it('STORY-051 AC5 the web, offline: the card needs a connection, whatever else is known', () => {
    expect(plan({ platform: 'web', online: false })).toEqual({ kind: 'offline_web' });
    expect(plan({ platform: 'web', online: false, managedIds: ['p-ravi'], people: [P('p-asha', 'Asha')] })).toEqual({ kind: 'offline_web' });
  });
});

describe('STORY-051 AC4 and security R7.3 the Call button builds a tel: link from digits and plus only', () => {
  it.each([
    ['+91 98765 43210', 'tel:+919876543210'], ['(022) 5555-0100', 'tel:02255550100'], ['112', 'tel:112'], ['  98765 43210  ', 'tel:9876543210'],
  ])('STORY-051 R7.3 %j gives %j', (phone, url) => { expect(callUrl(phone)).toBe(url); });
  it.each([
    ['12;javascript:x', 'tel:12'], ['98765\u202e43210', 'tel:9876543210'], ['1 2\n3', 'tel:123'], ['0123,456#', 'tel:0123456'], ['tel:112', 'tel:112'],
  ])('STORY-051 R7.3 %j can carry nothing else into the link: %j', (phone, url) => { expect(callUrl(phone)).toBe(url); });
  it.each(['', '   ', '+', '--', 'call me', '()'])('STORY-051 R7.3 %j has no digit: no link', (p) => { expect(callUrl(p)).toBeNull(); });
  it('STORY-051 R7.3 whatever the text, the link matches ^tel:[0-9+]+$', () => {
    for (const p of ['a1;b2', '1\u0000 2', '<script>9</script>', '9'.repeat(40)]) expect(callUrl(p)).toMatch(/^tel:[0-9+]+$/);
  });
  it('STORY-051 R7.3 not a text: no link, no throw', () => {
    for (const p of [null, undefined, 5, {}, ['112']]) expect(callUrl(p as never)).toBeNull();
  });
});
