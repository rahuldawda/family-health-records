// STORY-011 AC7, security 5 and 6 (S5-A8): who the upload flow lists, compares with a report's name and names in the banner. A withdrawn profile (the server's list) is never in the pool; while that list cannot be read the pool is
// closed (fail closed). Fake family API; synthetic people only. Both upload hosts (web and Android) call exactly these two functions.
import { describe, expect, it } from 'vitest';
import { initialForm, loadUploadFamily, uploadPool } from '../src/index.ts';

const memberships = [{ account_id: 'a-o', group_id: 'g', role: 'owner' as const, own_profile_id: 'p-o' }, { account_id: 'a-m', group_id: 'g', role: 'member' as const, own_profile_id: 'p-m' }];
const profiles = [
  { id: 'p-o', full_name: 'Olive Owner', date_of_birth: '1975-01-02', account_id: 'a-o', managed_by: null, approved_at: null },
  { id: 'p-m', full_name: 'Mona Member', date_of_birth: '1980-03-04', account_id: 'a-m', managed_by: null, approved_at: null },
  { id: 'p-w', full_name: 'Wanda Withdrawn', date_of_birth: '1950-12-20', account_id: null, managed_by: 'a-o', approved_at: null },
  { id: 'p-x', full_name: 'Xavier Xtra', date_of_birth: '1951-12-20', account_id: null, managed_by: 'a-o', approved_at: null },
];
const token = (sub: string) => `h.${btoa(JSON.stringify({ sub }))}.s`;
const api = (o: { withdrawn?: string[] | 'fail' | 'throw' }) => ({
  loadFamilyRows: async () => ({ ok: true as const, memberships, profiles }),
  listWithdrawn: async () => { if (o.withdrawn === 'throw') throw new Error('x'); return o.withdrawn === 'fail' || o.withdrawn === undefined ? { ok: false as const, code: 'offline' } : { ok: true as const, withdrawn: o.withdrawn.map((id) => ({ profileId: id, canUndo: true })) }; },
}) as never;
const S = { type: 'lab_report', date: null, lab: '', doctor: '', namedId: 'p-w' };

describe('STORY-011 AC7 the withdrawn list marks people and closes the pool when it cannot be read', () => {
  it('STORY-011 AC7 a withdrawn profile is marked, never listed, and never in the allowed ids; the banner for it never opens', async () => {
    const u = await loadUploadFamily(api({ withdrawn: ['p-w'] }), token('a-o'));
    expect(u?.poolClosed).toBe(false); expect(u?.fam.people.find((x) => x.id === 'p-w')?.withdrawn).toBe(true);
    const pool = uploadPool(u);
    expect(pool.people.map((x) => x.id)).toEqual(['p-o', 'p-m', 'p-x']); expect(pool.allowedIds).toEqual(['p-o', 'p-m', 'p-x']);
    expect(initialForm('p-o', S, '2026-12-22', pool.allowedIds).namedId).toBeNull();
  });
  it('STORY-011 AC7 when the withdrawn list cannot be read (a refusal or a throw) nobody is compared or named, but the people are still listed', async () => {
    for (const w of ['fail', 'throw'] as const) {
      const u = await loadUploadFamily(api({ withdrawn: w }), token('a-o'));
      expect(u?.poolClosed).toBe(true);
      const pool = uploadPool(u); expect(pool.allowedIds).toEqual([]); expect(pool.people.length).toBe(4);
      expect(initialForm('p-o', { ...S, namedId: 'p-x' }, '2026-12-22', pool.allowedIds).namedId).toBeNull();
    }
  });
  it('STORY-011 AC7 for a member only their own profile is in the pool; with no managed person the list is not asked for', async () => {
    const pool = uploadPool(await loadUploadFamily(api({ withdrawn: [] }), token('a-m'))); expect(pool.allowedIds).toEqual(['p-m']); expect(pool.onlyId).toBe('p-m');
    let asked = 0;
    const solo = { loadFamilyRows: async () => ({ ok: true as const, memberships, profiles: profiles.slice(0, 2) }), listWithdrawn: async () => { asked += 1; return { ok: true as const, withdrawn: [] }; } } as never;
    expect((await loadUploadFamily(solo, token('a-o')))?.poolClosed).toBe(false); expect(asked).toBe(0);
  });
  it('STORY-011 AC7 no family (no token, a failed load) is null and an empty pool', async () => {
    const down = { loadFamilyRows: async () => ({ ok: false as const, code: 'offline' }), listWithdrawn: async () => ({ ok: false as const, code: 'offline' }) } as never;
    expect(await loadUploadFamily(down, token('a-o'))).toBeNull(); expect(uploadPool(null).allowedIds).toEqual([]);
  });
});
