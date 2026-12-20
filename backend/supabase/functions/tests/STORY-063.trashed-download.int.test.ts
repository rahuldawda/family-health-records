// S4-8 (team lead, 21 Dec 2026): sign-download gives no link for a document in the trash (there is no preview in the Trash screen); it answers 404 like any document that is not there,
// and writes no `view` entry. Restoring the document gives the link back. Backend-written, not protected. Needs the functions server, the S3 emulator and the stand-in (`pnpm test:local int`).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { readJson, seedStorageWorld, signDownload, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); }, 180_000);
afterAll(async () => { await db?.close(); });

describe('STORY-063 a document in the trash has no download link', () => {
  it('STORY-063 trashed: 404 not_found for the owner and the uploader, no view entry; restored: 200 again', async () => {
    await db.exec(`update public.documents set deleted_at = now() where id = '${s.dXC}'`);
    await db.exec(`delete from public.activity_log where action = 'view'`);
    for (const who of [w.O, w.C, w.M]) {
      const res = await signDownload(who, s.dXC);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(await db.rows(`select count(*) from public.activity_log where action = 'view'`)).toEqual([['0']]);
    await db.exec(`update public.documents set deleted_at = null where id = '${s.dXC}'`);
    const ok = await signDownload(w.C, s.dXC);
    expect(ok.status).toBe(200);
    expect(typeof (await readJson(ok)).url).toBe('string');
  });
});
