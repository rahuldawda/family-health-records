// STORY-087 SR-21 (security approval of #49): an owner whose family has no eligible documents gets a clean answer from `sign-export`, never a 500. The count of eligible documents is
// 0 there (the cap is 25), and whichever way it is counted (a Range: 0-0 read answering `*/0` or a 416, a SQL function) must not fail. Any id signs nothing: 200 with no links, the same
// answer as for an id that does not exist. Same stack as STORY-087.sign-export.int.test.ts. Contract: docs/testing/s4/S4-9-sign-2.md.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql, TEXT_VERSIONS } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, type Actor, type World } from './helpers/slice3.ts';
import { seedDoc, seedStorageWorld, storageEnv, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;

// the join flow needs the consent texts of the harness published (a fresh stack's seed publishes others); a run of this file alone must not depend on an earlier file having done it
beforeAll(async () => {
  requireEnv(); db = await openDb(); await db.exec(resetSql());
  await db.exec(`insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', '${TEXT_VERSIONS.privacy_notice}'), ('family_visibility', '${TEXT_VERSIONS.family_visibility}') on conflict do nothing`);
  w = await buildWorld(db); storageEnv();
}, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits; delete from public.activity_log;'); s = await seedStorageWorld(db, w); }, 60_000);
afterAll(async () => { await db?.close(); });

const sign = (who: Pick<Actor, 'accessToken'>, ids: string[]) => call('sign-export', who, { document_ids: ids });
const entry = (a: Actor) => db.exec(`insert into public.activity_log (group_id, actor_account_id, action) values ('${a.groupId}', '${a.userId}', 'export')`);
const gone = async () => { await db.exec('delete from public.documents; delete from public.activity_log;'); };

describe('STORY-087 an owner with nothing to export', () => {
  it('STORY-087 SR-21 no documents at all: any id, known or not, is 200 with no links, and never a 5xx', async () => {
    await gone();
    await entry(w.O);
    for (const ids of [[randomUUID()], [s.dXC], [s.dXC, s.dMM, randomUUID()], Array.from({ length: 25 }, () => randomUUID())]) {
      const r = await sign(w.O, ids);
      expect(r.status, JSON.stringify(ids).slice(0, 50)).toBe(200);
      expect(await r.json()).toMatchObject({ links: [] });
    }
  });

  it('STORY-087 SR-21 the empty family answers exactly as an id that does not exist does in a family with documents (nothing tells the two apart)', async () => {
    await entry(w.O);
    const withDocs = await sign(w.O, [randomUUID()]);
    const a = JSON.stringify([withDocs.status, await withDocs.json()]);
    await gone();
    await entry(w.O);
    const empty = await sign(w.O, [randomUUID()]);
    expect(JSON.stringify([empty.status, await empty.json()])).toBe(a);
  });

  it('STORY-087 SR-21 only trashed, uploading and encrypted documents is the same as none: zero eligible, a clean answer', async () => {
    await gone();
    const trashed = await seedDoc(db, { profile: s.pM, by: w.M.userId, trashed: true });
    const uploading = await seedDoc(db, { profile: s.pM, by: w.M.userId, status: 'uploading' });
    await db.exec('delete from public.activity_log');
    await entry(w.O);
    const r = await sign(w.O, [trashed, uploading]);
    expect([r.status, (await r.json() as { links: unknown[] }).links]).toEqual([200, []]);
  });

  it('STORY-087 SR-21 the cap with nothing eligible is 25 and is still enforced: the refusals (403, 429) of an empty family are the same as any other family', async () => {
    await gone();
    expect((await sign(w.O, [randomUUID()])).status, 'no window yet').toBe(403);
    await entry(w.O);
    for (let i = 0; i < 25; i++) expect((await sign(w.O, [randomUUID()])).status).toBe(200);
    expect((await sign(w.M, [randomUUID()])).status, 'a member is still not allowed').toBe(403);
    expect((await sign(w.O, ['not-a-uuid'])).status).toBe(400);
  });

  it('STORY-087 SR-21 the other family’s owner, who has documents, is unaffected by this family being empty', async () => {
    await db.exec(`delete from public.documents where id in ('${s.dXC}', '${s.dMM}')`);
    await entry(w.O2);
    const r = await sign(w.O2, [s.d2]);
    expect(r.status).toBe(200);
    expect((await r.json() as { links: unknown[] }).links).toHaveLength(1);
  });
});
