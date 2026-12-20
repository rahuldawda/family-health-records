// STORY-058, STORY-071 AC5: the family view reshapes what the server returned and never filters or invents.
import { describe, expect, it } from 'vitest';
import { accountIdFromToken, ageInYears, buildActivity, buildFamily } from '../src/index.ts';

const memberships = [
  { account_id: 'a-o', group_id: 'g', role: 'owner' as const, own_profile_id: 'p-o' },
  { account_id: 'a-c', group_id: 'g', role: 'caregiver' as const, own_profile_id: 'p-c' },
];
const profiles = [
  { id: 'p-o', full_name: 'Olive Owner', date_of_birth: '1975-01-02', account_id: 'a-o', managed_by: null, approved_at: null },
  { id: 'p-c', full_name: 'Carol Caregiver', date_of_birth: '1980-03-04', account_id: 'a-c', managed_by: null, approved_at: null },
  { id: 'p-k', full_name: 'Kiran Kid', date_of_birth: '2016-06-01', account_id: null, managed_by: 'a-c', approved_at: null },
  { id: 'p-x', full_name: 'Xavier Xtra', date_of_birth: '1950-12-20', account_id: null, managed_by: 'a-o', approved_at: null },
];
const TODAY = '2026-12-20';

describe('STORY-058 the family view', () => {
  it('STORY-058 shows every profile it is given, marks you, and marks only an unapproved child as waiting', () => {
    const v = buildFamily({ memberships, profiles }, 'a-c', TODAY)!;
    expect(v.people.map((p) => p.id)).toEqual(['p-o', 'p-c', 'p-k', 'p-x']);
    expect(v.people.find((p) => p.isYou)?.id).toBe('p-c');
    expect(v.people.filter((p) => p.waiting).map((p) => p.id)).toEqual(['p-k']);
    expect(v.role).toBe('caregiver');
    expect(v.addedByName('p-k')).toBe('Carol Caregiver');
  });
  it('STORY-058 ages are whole years on the given day; a person with no membership row gives no view', () => {
    expect(ageInYears('2016-06-01', TODAY)).toBe(10);
    expect(ageInYears('2016-12-21', TODAY)).toBe(9);
    expect(buildFamily({ memberships, profiles }, 'someone-else', TODAY)).toBeNull();
  });
  it('STORY-058 managed people are those with no account, members those with one', () => {
    const v = buildFamily({ memberships, profiles }, 'a-o', TODAY)!;
    expect(v.managed.map((m) => m.id)).toEqual(['p-k', 'p-x']);
    expect(v.members.map((m) => [m.id, m.role])).toEqual([['a-o', 'owner'], ['a-c', 'caregiver']]);
  });
});

describe('STORY-071 AC4 AC5 the activity view', () => {
  const names = (id: string) => (id === 'a-o' ? 'Olive Owner' : null);
  const rows = [
    { id: '1', at: '2026-12-02T10:00:00Z', action: 'role_change', actor_account_id: 'a-o', target_account_id: 'a-unseen', new_role: 'viewer' },
    { id: '2', at: '2026-12-03T10:00:00Z', action: 'join', actor_account_id: null, target_account_id: null, new_role: null },
    { id: '3', at: '2026-12-04T10:00:00Z', action: 'purge', actor_account_id: null, target_account_id: null, new_role: null },
  ];
  it('STORY-071 a target the reader cannot see is hidden, a deleted actor is former, a purge is the system', () => {
    const [a, b, c] = buildActivity(rows, names);
    expect(a?.actor).toEqual({ kind: 'member', name: 'Olive Owner' });
    expect(a?.subject).toEqual({ hidden: true });
    expect(a?.role).toBe('viewer');
    expect(b?.actor).toEqual({ kind: 'former' });
    expect(c?.actor).toEqual({ kind: 'system' });
  });
});

describe('STORY-058 reading the account id from a token', () => {
  it('STORY-058 reads sub, and gives null for a token it cannot read', () => {
    const body = btoa(JSON.stringify({ sub: 'abc-123' })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    expect(accountIdFromToken(`h.${body}.s`)).toBe('abc-123');
    expect(accountIdFromToken('garbage')).toBeNull();
  });
});
