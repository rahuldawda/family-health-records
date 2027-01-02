// STORY-133 (core): what the Family page on a laptop needs of each person. Made-up people.
import { describe, expect, it } from 'vitest';
import { buildFamily } from '../src/family-view.ts';

describe('STORY-133 Family on a laptop (core)', () => {
  it('STORY-133 AC19 a person has the birth date and, with a sign-in, the role', () => {
    const v = buildFamily({
      memberships: [{ account_id: 'u1', group_id: 'g', role: 'owner', own_profile_id: 'a' }],
      profiles: [
        { id: 'a', full_name: 'Asha Rao', date_of_birth: '1980-03-12', account_id: 'u1', managed_by: null, approved_at: '2026-01-01T00:00:00Z', relationship: null },
        { id: 'b', full_name: 'Lakshmi Rao', date_of_birth: null, account_id: null, managed_by: 'u1', approved_at: '2026-01-01T00:00:00Z', relationship: 'parent' },
      ],
    } as never, 'u1', '2026-12-19' as never);
    const by = (id: string) => v!.people.find((p) => p.id === id)!;
    expect(by('a')).toMatchObject({ born: '1980-03-12', role: 'owner' });
    expect(by('b')).not.toHaveProperty('born'); expect(by('b')).not.toHaveProperty('role');
  });
});
