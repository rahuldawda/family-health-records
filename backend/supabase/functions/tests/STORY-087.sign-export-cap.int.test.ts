// STORY-087 SR-21, security review of PR #51: M-51-1 (the window cap is 2 x eligible + 25 however many documents there are: PostgREST returns at most max_rows = 1000 rows, so the count must not be
// taken by reading rows) and L-51-1 (the counter is taken atomically: parallel calls whose sum passes the cap cannot all succeed). Contract: docs/testing/s4/S4-9-sign-2.md.
// Same stack as STORY-087.sign-export.int.test.ts. The L-51-1 database function is tested in STORY-087_rate_limit_take.test.sql.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, type Actor, type World } from './helpers/slice3.ts';
import { seedStorageWorld, storageEnv, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;

beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); storageEnv(); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits; delete from public.activity_log;'); s = await seedStorageWorld(db, w); }, 60_000);
afterAll(async () => { await db?.close(); });

const sign = (who: Pick<Actor, 'accessToken'>, ids: string[]) => call('sign-export', who, { document_ids: ids });
const entry = (a: Actor) => db.exec(`insert into public.activity_log (group_id, actor_account_id, action) values ('${a.groupId}', '${a.userId}', 'export')`);
/** n cheap eligible documents on P_M (ready, live, encryption 0), made before any window opens; returns their ids. The insert trigger's `upload` entries are removed again. */
async function seedMany(n: number): Promise<string[]> {
  const rows = await db.rows(`insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status)
    select gen_random_uuid(), '${s.pM}', '${w.M.userId}', repeat('a', 64), repeat('b', 64), 'application/pdf', 100, 'ready' from generate_series(1, ${n}) returning id`);
  await db.exec(`delete from public.activity_log`);
  return rows.map((r) => r[0]!);
}
const eligible = async () => Number((await db.rows(`select count(*) from public.documents d join public.profiles p on p.id = d.profile_id where p.group_id = '${w.g1}' and d.status = 'ready' and d.deleted_at is null and d.encryption_version = 0`))[0]![0]);

describe('STORY-087 M-51-1 the cap does not stop at max_rows', () => {
  it('STORY-087 M-51-1 with more than 1,000 eligible documents an owner signs 2 x N + 25 links in one window, and the next one is 429', async () => {
    const ids = await seedMany(1100);
    const n = await eligible();
    expect(n, 'more eligible documents than PostgREST max_rows (1000)').toBeGreaterThan(1000);
    const cap = 2 * n + 25;
    expect(cap, 'the old cap, 2 x 1000 + 25, is below this one').toBeGreaterThan(2025);
    await entry(w.O);
    const all = [...ids, s.dXC, s.dMM];
    let signed = 0;
    for (let i = 0; signed + 25 <= cap; i++) {
      const batch = Array.from({ length: 25 }, (_, k) => all[(i * 25 + k) % all.length]!);
      const r = await sign(w.O, batch);
      expect(r.status, `batch ${i + 1}, ${signed} links signed so far, cap ${cap}`).toBe(200);
      signed += 25;
    }
    expect(signed, 'went past the old cap of 2,025').toBeGreaterThan(2025);
    const rest = cap - signed;
    if (rest > 0) expect((await sign(w.O, all.slice(0, rest))).status).toBe(200);
    const over = await sign(w.O, [all[0]!]);
    expect([over.status, await over.json()]).toEqual([429, { error: 'rate_limited' }]);
  }, 300_000);

  it('STORY-087 M-51-1 the cap follows the number of documents, not a constant: with 1,100 eligible it is more than with 10', async () => {
    const n0 = await eligible();
    await seedMany(1100);
    const n1 = await eligible();
    expect(n1 - n0).toBe(1100);
    await entry(w.O);
    // 2 x n0 + 25 would already be spent by now if the function counted a fixed or capped number: sign more than that in one window
    const need = 2 * n0 + 25 + 1;
    const ids = (await db.rows(`select id from public.documents where profile_id = '${s.pM}' limit 25`)).map((r) => r[0]!);
    let done = 0;
    while (done < need) { expect((await sign(w.O, ids)).status).toBe(200); done += ids.length; }
  }, 120_000);
});

describe('STORY-087 L-51-1 parallel calls cannot pass the cap together', () => {
  it('STORY-087 L-51-1 four calls of 25 at once, with room for one: exactly one is 200 and three are 429, in every round', async () => {
    const ids = await seedMany(60);
    const n = await eligible();
    const cap = 2 * n + 25;
    expect(cap).toBeGreaterThan(75);
    await entry(w.O);
    for (let round = 1; round <= 3; round++) {
      await db.exec('delete from public.rate_limit_hits');
      // use up all but 34 of the cap, in sequence
      let used = 0;
      while (used < cap - 34) { const take = Math.min(25, cap - 34 - used); expect((await sign(w.O, ids.slice(0, take))).status).toBe(200); used += take; }
      const room = cap - used;
      expect(room, 'room left for the race').toBe(34);
      const results = await Promise.all([0, 1, 2, 3].map((k) => sign(w.O, ids.slice(k, k + 25))));
      const statuses = results.map((r) => r.status).sort();
      expect(statuses, `round ${round}: ${statuses.join(',')}`).toEqual([200, 429, 429, 429]);
    }
  }, 180_000);

  it('STORY-087 L-51-1 a refused parallel call has no links in its answer, and what was granted adds up to no more than the room', async () => {
    const ids = await seedMany(60);
    const cap = 2 * (await eligible()) + 25;
    await entry(w.O);
    let used = 0;
    while (used < cap - 40) { const take = Math.min(25, cap - 40 - used); expect((await sign(w.O, ids.slice(0, take))).status).toBe(200); used += take; }
    const room = cap - used; // 40: room for one call of 25, not for two
    const results = await Promise.all([0, 1].map(async (k) => { const r = await sign(w.O, ids.slice(k, k + 25)); return { status: r.status, body: (await r.json()) as { links?: unknown[]; error?: string } }; }));
    for (const r of results) if (r.status === 429) expect(r.body).toEqual({ error: 'rate_limited' });
    const granted = results.filter((r) => r.status === 200).reduce((n, r) => n + (r.body.links?.length ?? 0), 0);
    expect(granted).toBeLessThanOrEqual(room);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  }, 180_000);
});
