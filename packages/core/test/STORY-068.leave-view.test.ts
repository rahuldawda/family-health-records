// STORY-068 AC10: the numbers the leave screens show (what goes with a person, what stays) and who the owner's list names.
import { describe, expect, it } from 'vitest';
import { buildFamily, buildLeave, countLeave, type ProfileRow } from '../src/index.ts';

const memberships = [
  { account_id: 'a-o', group_id: 'g', role: 'owner' as const, own_profile_id: 'p-o' },
  { account_id: 'a-m', group_id: 'g', role: 'member' as const, own_profile_id: 'p-m' },
  { account_id: 'a-v', group_id: 'g', role: 'viewer' as const, own_profile_id: 'p-v' },
];
const profiles: ProfileRow[] = [
  ...['o', 'm', 'v'].map((x) => ({ id: `p-${x}`, full_name: `Person ${x}`, date_of_birth: '1970-01-01', account_id: `a-${x}`, managed_by: null, approved_at: null })),
  { id: 'p-n', full_name: 'Nani Leave', date_of_birth: '1940-01-01', account_id: null, managed_by: 'a-m', approved_at: null },
];
// two reports on the member's page (one added by the owner), one the member added for Nani
const documents = [
  { profile_id: 'p-m', uploaded_by: 'a-m' }, { profile_id: 'p-m', uploaded_by: 'a-o' }, { profile_id: 'p-n', uploaded_by: 'a-m' }, { profile_id: 'p-o', uploaded_by: 'a-o' },
];
const req = (id: string, account: string, status: 'pending' | 'approved' | 'declined', at: string, group = 'g') => ({ id, account_id: account, group_id: group, status, requested_at: at, decided_at: status === 'pending' ? null : at });

describe('STORY-068 AC10 what goes and what stays', () => {
  it('STORY-068 AC10 goes is every report on the person\'s own page whoever added it; stays is what they added for other pages', () => {
    expect(countLeave(documents, 'a-m', 'p-m')).toEqual({ goes: 2, stays: 1 });
  });
  it('STORY-068 AC10 a person with no reports has nothing going and nothing staying; without an own page nothing goes', () => {
    expect(countLeave(documents, 'a-v', 'p-v')).toEqual({ goes: 0, stays: 0 });
    expect(countLeave(documents, 'a-m', null)).toEqual({ goes: 0, stays: 2 });
  });
});

describe('STORY-068 the leave view', () => {
  const asOwner = buildFamily({ memberships, profiles }, 'a-o', '2026-12-20')!;
  const asMember = buildFamily({ memberships, profiles }, 'a-m', '2026-12-20')!;

  it('STORY-068 AC1 the owner sees pending requests of people still in the family, oldest first, with their counts and name', () => {
    const v = buildLeave({ documents, requests: [req('r2', 'a-v', 'pending', '2026-12-20T10:00:00Z'), req('r1', 'a-m', 'pending', '2026-12-19T10:00:00Z')] }, asOwner);
    expect(v.forOwner.map((r) => [r.id, r.name, r.goes, r.stays])).toEqual([['r1', 'Person m', 2, 1], ['r2', 'Person v', 0, 0]]);
    expect(v.mine.status).toBe('none');
  });
  it('STORY-068 AC7 decided requests, another group\'s requests and people no longer in the family are not listed', () => {
    const v = buildLeave({ documents, requests: [req('r1', 'a-m', 'declined', '2026-12-19T10:00:00Z'), req('r2', 'a-v', 'pending', '2026-12-19T10:00:00Z', 'other'), req('r3', 'a-gone', 'pending', '2026-12-19T10:00:00Z')] }, asOwner);
    expect(v.forOwner).toEqual([]);
  });
  it('STORY-068 AC7 the person\'s own newest request decides what they see: pending, declined (until they ask again), or approved once they have left', () => {
    const at = (s: string) => `2026-12-${s}T10:00:00Z`;
    expect(buildLeave({ documents, requests: [req('r1', 'a-m', 'pending', at('20'))] }, asMember).mine.status).toBe('pending');
    expect(buildLeave({ documents, requests: [req('r1', 'a-m', 'declined', at('19'))] }, asMember).mine.status).toBe('declined');
    expect(buildLeave({ documents, requests: [req('r1', 'a-m', 'declined', at('19')), req('r2', 'a-m', 'pending', at('20'))] }, asMember).mine.status).toBe('pending');
    expect(buildLeave({ documents, requests: [req('r1', 'a-m', 'approved', at('19'))] }, asMember).mine.status).toBe('approved');
    expect(buildLeave({ documents, requests: [req('r1', 'a-v', 'declined', at('19'))] }, asMember).mine.status).toBe('none');
  });
  it('STORY-068 AC1 a member never gets an owner list, even if rows came back', () => {
    expect(buildLeave({ documents, requests: [req('r1', 'a-v', 'pending', '2026-12-19T10:00:00Z')] }, asMember).forOwner).toEqual([]);
  });
});
