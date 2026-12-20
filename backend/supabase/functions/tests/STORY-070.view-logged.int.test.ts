// STORY-070 AC2: a signed download link written for a person writes one `view` entry for that account and document (ids only), through the real sign-download function.
// Edge case (STORY-070): for views the link is still issued when the log write fails; that failure path cannot be injected over HTTP and is not tested here.
// Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-7. Env: helpers/storage.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { seedStorageWorld, signDownload, storageEnv, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); storageEnv(); }, 180_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec(`delete from public.activity_log`); });
const entries = () => db.rows(`select action, actor_account_id, document_id, profile_id, group_id, target_account_id, invite_id, old_role, new_role from public.activity_log order by at, id`);

describe('STORY-070 AC2 every issued download link is logged', () => {
  it('STORY-070 AC2 one view entry per link: the requester, the document, its profile and its group, and no other id or role', async () => {
    expect((await signDownload(w.V, s.dXC)).status).toBe(200);
    expect(await entries()).toEqual([['view', w.V.userId, s.dXC, s.pX, w.g1, '', '', '', '']]);
  });

  it('STORY-070 AC2 each person is logged under their own account, and two links for the same document are two entries', async () => {
    await signDownload(w.O, s.dMM);
    await signDownload(w.O, s.dMM);
    await signDownload(w.C, s.dMM);
    expect((await entries()).map((r) => [r[0], r[1], r[2]])).toEqual([['view', w.O.userId, s.dMM], ['view', w.O.userId, s.dMM], ['view', w.C.userId, s.dMM]]);
  });

  it('STORY-070 AC2 a refused request writes nothing: another family\'s document, an unknown id, no session', async () => {
    expect((await signDownload(w.O, s.d2)).status).toBe(404);
    expect((await signDownload(w.M, '00000000-0000-0000-0000-0000000000f7')).status).toBe(404);
    expect((await signDownload(null, s.dXC)).status).toBe(401);
    expect(await entries()).toEqual([]);
  });

  it('STORY-070 AC2 the other family sees its own entry and none of the first family\'s', async () => {
    await signDownload(w.O, s.dXC);
    await signDownload(w.O2, s.d2);
    const rows = await db.rows(`select actor_account_id, group_id from public.activity_log order by at`);
    expect(rows).toEqual([[w.O.userId, w.g1], [w.O2.userId, w.g2]]);
  });

  it('STORY-070 AC8 AC2 the entry holds ids and an action word only: nothing that looks like a hash, key, name or type', async () => {
    await signDownload(w.M, s.dMM);
    const text = JSON.stringify(await db.rows(`select * from public.activity_log`));
    const key = (await db.rows(`select object_key, sha256 from public.documents where id = '${s.dMM}'`))[0]!;
    for (const secret of [key[0]!, key[1]!, 'application/pdf', 'Storage', 'Mina']) expect(text.includes(secret), secret).toBe(false);
  });
});
