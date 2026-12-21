// STORY-087 AC7, AC9 and SR-17, SR-21 through the real `sign-export` Edge Function against the S3-compatible emulator (slice 4, PR S4-9 backend). Contract: docs/testing/s4/S4-9-sign.md,
// from the security design of 20 Dec 2026. POST {document_ids: [1 to 25 uuids]} -> 200 {links: [{document_id, url}], expires_in}. The caller must be the owner and must hold an `export` entry
// younger than 60 minutes (written by record_export(), migration 20261221110000). Needs the stack of STORY-063 (helpers/storage.ts env) plus FUNCTIONS_LOG_FILE for the log case.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, type Actor, type World } from './helpers/slice3.ts';
import { completeUpload, createUpload, parts, pdfBytes, putFile, readJson, seedDoc, seedStorageWorld, storageEnv, uploadReq, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;
const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';

beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); storageEnv(); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits; delete from public.activity_log;'); s = await seedStorageWorld(db, w); }, 60_000);
afterAll(async () => { await db?.close(); });

const sign = (who: Pick<Actor, 'accessToken'> | null, ids: unknown) => call('sign-export', who, { document_ids: ids });
/** An `export` entry for the account, `minutesAgo` old, as record_export() writes it (ids and the action word only). */
const entry = (a: Actor, minutesAgo = 0) => db.exec(`insert into public.activity_log (group_id, actor_account_id, action, at) values ('${a.groupId}', '${a.userId}', 'export', now() - interval '${minutesAgo} minutes')`);
const count = async (sql: string) => Number((await db.rows(sql))[0]![0]);
/** How many documents the owner may sign: ready, not in the Trash, not encrypted, in the family (what the function counts). */
const eligible = () => count(`select count(*) from public.documents d join public.profiles p on p.id = d.profile_id where p.group_id = '${w.g1}' and d.status = 'ready' and d.deleted_at is null and d.encryption_version = 0`);
const more = async (n: number) => { const ids: string[] = []; for (let i = 0; i < n; i++) ids.push(await seedDoc(db, { profile: s.pM, by: w.M.userId })); return ids; };
const body = async (r: Response) => (await r.json()) as { links?: { document_id: string; url: string }[]; expires_in?: number; error?: string };

describe('STORY-087 SR-17 who may sign', () => {
  it('STORY-087 no session, a garbage token, an expired token and the publishable key alone are 401 and sign nothing', async () => {
    await entry(w.O);
    for (const who of [null, { accessToken: 'not.a.jwt' }, { accessToken: 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.x' }, { accessToken: key }]) {
      const r = await sign(who, [s.dXC]);
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ error: 'unauthorized' });
    }
  });

  it.each(['GET', 'PUT', 'DELETE', 'PATCH'])('STORY-087 %s is 405 (POST only), even with a valid owner session and an open window', async (method) => {
    await entry(w.O);
    const r = await fetch(`${url}/functions/v1/sign-export`, { method, headers: { authorization: `Bearer ${w.O.accessToken}`, 'content-type': 'application/json' } });
    expect(r.status).toBe(405);
  });

  it('STORY-087 the ids travel in the POST body only: ids in the query string, an empty body, a non-JSON body, extra keys and a bare array are 400, and sign nothing', async () => {
    await entry(w.O);
    const post = (path: string, b: string | undefined) => fetch(`${url}/functions/v1/sign-export${path}`, { method: 'POST', headers: { authorization: `Bearer ${w.O.accessToken}`, 'content-type': 'application/json' }, body: b });
    expect((await post(`?document_ids=${s.dXC}`, undefined)).status).toBe(400);
    expect((await post(`?document_ids=${s.dXC}`, '{}')).status).toBe(400);
    expect((await post('', 'not json')).status).toBe(400);
    expect((await post('', JSON.stringify([s.dXC]))).status).toBe(400);
    expect((await post('', JSON.stringify({ document_ids: [s.dXC], profile_id: s.pM }))).status).toBe(400);
    expect((await post('', JSON.stringify({ document_ids: [s.dXC] }))).status, 'control: the right body is accepted').toBe(200);
  });

  it.each([['caregiver', () => w.C], ['member', () => w.M], ['viewer', () => w.V]] as const)('STORY-087 the %s is 403 not_allowed, even holding an export entry of their own, and nothing is signed', async (_n, who) => {
    await entry(who());
    const r = await sign(who(), [s.dXC]);
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'not_allowed' });
  });

  it('STORY-087 the other family’s owner signs nothing of this family: its documents come back as if they did not exist', async () => {
    await entry(w.O2);
    const r = await sign(w.O2, [s.dXC, s.dMM]);
    expect(r.status).toBe(200);
    expect((await body(r)).links).toEqual([]);
  });
});

describe('STORY-087 SR-17 the export window', () => {
  it('STORY-087 an owner with no export entry is 403 export_not_started', async () => {
    const r = await sign(w.O, [s.dXC]);
    expect([r.status, await r.json()]).toEqual([403, { error: 'export_not_started' }]);
  });

  it('STORY-087 an entry 61 minutes old does not open a window; one 59 minutes old does', async () => {
    await entry(w.O, 61);
    expect((await sign(w.O, [s.dXC])).status).toBe(403);
    await entry(w.O, 59);
    expect((await sign(w.O, [s.dXC])).status).toBe(200);
  });

  it('STORY-087 another account’s export entry does not open the window for the owner', async () => {
    await entry(w.C); await entry(w.O2);
    expect((await sign(w.O, [s.dXC])).status).toBe(403);
  });

  it('STORY-087 an entry of another action by the owner (a view, an upload) does not open it', async () => {
    await db.exec(`insert into public.activity_log (group_id, actor_account_id, action) values ('${w.g1}', '${w.O.userId}', 'view'), ('${w.g1}', '${w.O.userId}', 'upload')`);
    expect((await sign(w.O, [s.dXC])).status).toBe(403);
  });

  it('STORY-087 end to end: record_export() as the owner (the real RPC) opens the window, and leaves exactly one export entry', async () => {
    const rpc = await fetch(`${url}/rest/v1/rpc/record_export`, { method: 'POST', headers: { apikey: key, authorization: `Bearer ${w.O.accessToken}`, 'content-type': 'application/json' }, body: '{}' });
    expect(rpc.status).toBeLessThan(300);
    expect((await sign(w.O, [s.dXC, s.dMM])).status).toBe(200);
    expect(await count(`select count(*) from public.activity_log where action = 'export'`)).toBe(1);
  });

  it('STORY-087 a fourth window within one hour is 429 rate_limited; three are fine; windows older than an hour do not count', async () => {
    await entry(w.O, 50); await entry(w.O, 40); await entry(w.O, 30);
    expect((await sign(w.O, [s.dXC])).status, 'three windows').toBe(200);
    await entry(w.O, 1);
    const r = await sign(w.O, [s.dXC]);
    expect([r.status, await r.json()]).toEqual([429, { error: 'rate_limited' }]);
    await db.exec(`delete from public.activity_log; delete from public.rate_limit_hits;`);
    await entry(w.O, 120); await entry(w.O, 90); await entry(w.O, 70); await entry(w.O, 2);
    expect((await sign(w.O, [s.dXC])).status, 'three old windows and a new one').toBe(200);
  });
});

describe('STORY-087 limits on one call', () => {
  it('STORY-087 no ids, an empty list, 26 distinct ids, a non-UUID and a non-array are 400; 25 distinct ids are accepted', async () => {
    await entry(w.O);
    const ids25 = [s.dXC, s.dMM, ...(await more(23))];
    for (const bad of [[], undefined, null, 'x', {}, [...ids25, randomUUID()], [s.dXC, 'not-a-uuid'], [s.dXC, 42], [s.dXC.toUpperCase().slice(0, 35)], ['../etc/passwd']]) {
      const r = await sign(w.O, bad);
      expect(r.status, JSON.stringify(bad)?.slice(0, 40)).toBe(400);
      expect(await r.json()).toEqual({ error: 'bad_request' });
    }
    const ok = await sign(w.O, ids25);
    expect(ok.status).toBe(200);
    expect((await body(ok)).links).toHaveLength(25);
  });

  it('STORY-087 a duplicated id is signed once', async () => {
    await entry(w.O);
    const r = await body(await sign(w.O, [s.dXC, s.dXC, s.dMM, s.dXC]));
    expect(r.links!.map((l) => l.document_id).sort()).toEqual([s.dXC, s.dMM].sort());
  });

  it('STORY-087 duplicates count once against the window cap: the cap is 2 x eligible + 25, and the call after it is 429', async () => {
    await more(2);
    await entry(w.O);
    const cap = 2 * (await eligible()) + 25;
    const dup = Array(25).fill(s.dXC);
    for (let i = 0; i < cap; i++) expect((await sign(w.O, dup)).status, `link ${i + 1} of ${cap}`).toBe(200);
    const over = await sign(w.O, [s.dXC]);
    expect([over.status, await over.json()]).toEqual([429, { error: 'rate_limited' }]);
  }, 120_000);

  it('STORY-087 the cap counts links signed, not calls: a call of several ids uses several', async () => {
    await entry(w.O);
    const cap = 2 * (await eligible()) + 25;
    const three = [s.dXC, s.dMM, (await more(1))[0]!];
    const full = Math.floor(cap / 3);
    for (let i = 0; i < full; i++) expect((await sign(w.O, three)).status).toBe(200);
    for (let i = 0; i < cap - full * 3; i++) expect((await sign(w.O, [s.dXC])).status).toBe(200);
    expect((await sign(w.O, [s.dXC])).status).toBe(429);
  }, 120_000);

  it('STORY-087 a refused call (403, 400, 401) uses none of the cap', async () => {
    await entry(w.O);
    const cap = 2 * (await eligible()) + 25;
    for (let i = 0; i < 5; i++) { await sign(w.M, [s.dXC]); await sign(w.O, ['bad']); await sign(null, [s.dXC]); }
    for (let i = 0; i < cap; i++) expect((await sign(w.O, [s.dXC])).status).toBe(200);
  }, 120_000);
});

describe('STORY-087 what is left out', () => {
  it('STORY-087 another family’s document, a trashed one, one still uploading, one with encryption_version other than 0 and one that does not exist are all absent from the answer', async () => {
    await entry(w.O);
    const trashed = await seedDoc(db, { profile: s.pM, by: w.M.userId, trashed: true });
    const uploading = await seedDoc(db, { profile: s.pM, by: w.M.userId, status: 'uploading' });
    const encrypted = await seedDoc(db, { profile: s.pM, by: w.M.userId });
    await db.exec(`alter table public.documents drop constraint documents_encryption_version_check; update public.documents set encryption_version = 1 where id = '${encrypted}'`);
    try {
      const r = await body(await sign(w.O, [s.dXC, s.d2, trashed, uploading, encrypted, randomUUID()]));
      expect(r.links!.map((l) => l.document_id)).toEqual([s.dXC]);
    } finally {
      await db.exec(`update public.documents set encryption_version = 0 where id = '${encrypted}'; alter table public.documents add constraint documents_encryption_version_check check (encryption_version = 0)`);
    }
  });

  it('STORY-087 each kind of ineligible id alone gets the same answer: same status, same shape, no reason, so no id can be probed', async () => {
    await entry(w.O);
    const trashed = await seedDoc(db, { profile: s.pM, by: w.M.userId, trashed: true });
    const uploading = await seedDoc(db, { profile: s.pM, by: w.M.userId, status: 'uploading' });
    const answers: string[] = [];
    for (const id of [s.d2, trashed, uploading, randomUUID()]) {
      const r = await sign(w.O, [id]);
      const b = await body(r);
      answers.push(JSON.stringify([r.status, b]));
    }
    expect(new Set(answers).size).toBe(1);
    expect(JSON.parse(answers[0]!)[0]).toBe(200);
    expect(JSON.parse(answers[0]!)[1]).toMatchObject({ links: [] });
    expect(answers[0]).not.toMatch(/trash|upload|encrypt|family|not_found|exists/i);
  });

  it('STORY-087 a document of a profile the owner cannot read (consent withdrawn) is signed for the owner, who still reads it (STORY-063): the owner gets what RLS gives the owner, no more and no less', async () => {
    await entry(w.O);
    const hidden = (await db.rows(`select id from public.documents where profile_id = '${s.pX}' limit 1`))[0]![0]!;
    await db.exec(`update public.consent_records set withdrawn_at = now() where subject_profile_id = '${s.pX}'`);
    try {
      const visible = (await db.rows(`select 1 from public.documents where id = '${hidden}'`)).length === 1;
      expect(visible).toBe(true); // the owner still reads it (STORY-063): so it is signed
      const r = await body(await sign(w.O, [hidden]));
      expect(r.links).toHaveLength(1);
    } finally { await db.exec(`update public.consent_records set withdrawn_at = null where subject_profile_id = '${s.pX}'`); }
  });
});

describe('STORY-087 SR-21 the links', () => {
  async function realDoc(): Promise<string> {
    await db.exec('delete from public.rate_limit_hits');
    const profile = (await db.rows(`select own_profile_id from public.memberships where account_id = '${w.C.userId}'`))[0]![0]!;
    const bytes = pdfBytes(300);
    const created = await readJson(await createUpload(w.C, uploadReq(profile, bytes)));
    expect((await putFile(created, bytes)).status).toBeLessThan(300);
    expect((await completeUpload(w.C, created.document_id)).status).toBe(200);
    return String(created.document_id);
  }

  it('STORY-087 SR-21 a link is a presigned GET for the document, lives at most 300 s, and carries the generic file name', async () => {
    await entry(w.O);
    const id = await realDoc();
    const r = await body(await sign(w.O, [id, s.dXC]));
    expect(r.expires_in).toBe(storageEnv().ttl);
    expect(r.expires_in!).toBeLessThanOrEqual(300);
    expect(r.links!.map((l) => l.document_id).sort()).toEqual([id, s.dXC].sort());
    for (const l of r.links!) {
      const p = parts(l.url);
      expect(Number(p.query['x-amz-expires'])).toBe(storageEnv().ttl);
      expect(Number(p.query['x-amz-expires'])).toBeLessThanOrEqual(300);
      expect(p.query['response-content-disposition']).toBe('attachment; filename="document.pdf"');
      expect(p.query['response-content-type']).toBe('application/pdf');
      expect(p.query['x-amz-signedheaders']).toBe('host');
      expect(l.url).not.toMatch(/filename="(?!document\.)/);
    }
  });

  it('STORY-087 SR-21 the link downloads the file with the generic name, and a PUT or a DELETE with it is refused', async () => {
    await entry(w.O);
    const id = await realDoc();
    const [l] = (await body(await sign(w.O, [id]))).links!;
    const get = await fetch(l!.url);
    expect(get.status).toBe(200);
    expect(get.headers.get('content-disposition')).toBe('attachment; filename="document.pdf"');
    expect(Buffer.from(await get.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
    const [l2] = (await body(await sign(w.O, [id]))).links!;
    expect((await fetch(l2!.url, { method: 'PUT', body: 'overwritten' })).status).toBeGreaterThanOrEqual(400);
    expect((await fetch(l2!.url, { method: 'DELETE' })).status).toBeGreaterThanOrEqual(400);
    const [l3] = (await body(await sign(w.O, [id]))).links!;
    const again = await fetch(l3!.url);
    expect(again.status, 'the file is untouched').toBe(200);
    expect(Buffer.from(await again.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('STORY-087 no link works after its life: a 3 second link answers an error after 4 seconds', async () => {
    await entry(w.O);
    const id = await realDoc();
    const [l] = (await body(await sign(w.O, [id]))).links!;
    await new Promise((r) => setTimeout(r, (storageEnv().ttl + 1) * 1000));
    expect((await fetch(l!.url)).status).toBeGreaterThanOrEqual(400);
  });

  it('STORY-087 SR-17 signing writes no `view` entry and no other entry: the one export entry stands for the whole export', async () => {
    await entry(w.O);
    await sign(w.O, [s.dXC, s.dMM]);
    await sign(w.O, [s.dXC]);
    expect(await count(`select count(*) from public.activity_log where action = 'view'`)).toBe(0);
    expect(await count(`select count(*) from public.activity_log where action <> 'upload'`)).toBe(1); // seeding writes `upload` entries; signing writes none
  });

  it('STORY-087 the links of one call are distinct per document and none points at another document’s object', async () => {
    await entry(w.O);
    const r = await body(await sign(w.O, [s.dXC, s.dMM]));
    const keys = await db.rows(`select id, object_key from public.documents where id in ('${s.dXC}', '${s.dMM}')`);
    for (const l of r.links!) {
      const mine = keys.find((k) => k[0] === l.document_id)![1]!;
      const other = keys.find((k) => k[0] !== l.document_id)![1]!;
      expect(parts(l.url).path).toContain(mine);
      expect(parts(l.url).path).not.toContain(other);
    }
  });
});

describe('STORY-096 what the function logs', () => {
  it('STORY-096 AC3 only `export.sign` with a count, and `export_not_started` bare: no document id, link, signature, object key, token or name reaches the function log', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    await sign(w.O, [s.dXC]);                          // not started
    await entry(w.O);
    const ok = await body(await sign(w.O, [s.dXC, s.dMM, randomUUID()]));
    await sign(w.M, [s.dXC]);                          // not allowed
    await sign(w.O, ['bad']);                          // bad request
    await sign({ accessToken: 'garbage' }, [s.dXC]);   // unauthorised
    await new Promise((r) => setTimeout(r, 1500));
    const log = readFileSync(logFile, 'utf8').slice(startAt);
    expect(log.length).toBeGreaterThan(0);
    const keys = await db.rows(`select object_key from public.documents`);
    const secrets = [s.dXC, s.dMM, s.pM, w.O.userId, w.M.userId, w.O.accessToken, w.M.accessToken, ...keys.map((k) => k[0]!), ...ok.links!.flatMap((l) => [l.url, parts(l.url).query['x-amz-signature']!]), 'X-Amz-Signature', 'document.pdf'];
    for (const v of secrets) expect(log.includes(v), `${v.slice(0, 12)}... found in the function log`).toBe(false);
    const events = log.split('\n').filter((l) => l.includes('"event":"export')).map((l) => JSON.parse(l.slice(l.indexOf('{'))) as Record<string, unknown>);
    expect(events.some((e) => e.event === 'export.sign' && e.count === 2), 'one export.sign with count 2').toBe(true);
    for (const e of events) {
      expect(['export.sign', 'export_not_started']).toContain(e.event);
      for (const k of Object.keys(e)) expect(['event', 'count']).toContain(k);
    }
  });
});
