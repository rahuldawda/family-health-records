// STORY-071 AC1, AC5: a saved emergency card in Activity. The person is named only when the reader can see them, and "their own" is told by the person's id, never by the name. Synthetic people only.
import { describe, expect, it } from 'vitest';
import { buildFamily, loadActivityPage, type FamilyApi } from '../src/index.ts';

const profile = (id: string, full_name: string, account_id: string | null) => ({ id, full_name, date_of_birth: '1960-01-01', account_id, managed_by: null, approved_at: '2026-01-01T00:00:00Z' });
const family = buildFamily({
  memberships: [{ account_id: 'a-ravi', group_id: 'g', role: 'owner', own_profile_id: 'p-ravi' }],
  profiles: [profile('p-ravi', 'Ravi Shah', 'a-ravi'), profile('p-namesake', 'Ravi Shah', null), profile('p-asha', 'Asha Shah', null)],
}, 'a-ravi', '2026-12-31')!;
const entry = async (profile_id: string, actor = 'a-ravi') => {
  const row = { id: '1', at: '2026-12-31T10:00:00Z', action: 'emergency_edit', actor_account_id: actor, target_account_id: null, new_role: null, profile_id, document_id: null };
  const r = await loadActivityPage({ loadActivityRows: async () => ({ ok: true, rows: [row], hasMore: false }) } as unknown as FamilyApi, 't', family, { limit: 50 });
  if (!r.ok) throw new Error('not read');
  return r.entries[0]!;
};

describe('STORY-071 a saved emergency card', () => {
  it('STORY-071 AC1 names the person', async () => { const e = await entry('p-asha'); expect(e.subject).toEqual({ name: 'Asha Shah' }); expect(e.own).toBeUndefined(); });
  it('STORY-071 AC1 the actor\'s own card is "own"; the card of someone with the same name is not', async () => {
    expect((await entry('p-ravi')).own).toBe(true);
    expect((await entry('p-namesake')).own).toBeUndefined();
  });
  it('STORY-071 AC5 a person the reader cannot see is never named', async () => { expect((await entry('p-hidden')).subject).toEqual({ hidden: true }); });
  it('STORY-071 AC5 an actor the reader cannot see is a former member, and nothing is "their own"', async () => {
    const e = await entry('p-asha', 'a-gone'); expect(e.actor).toEqual({ kind: 'former' }); expect(e.own).toBeUndefined();
  });
});
