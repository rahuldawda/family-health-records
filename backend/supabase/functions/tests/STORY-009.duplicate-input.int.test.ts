// STORY-009 AC-2 and SEC-A9-08 (S5-A9, security review L-A9-1): `p_hashes` of find_duplicate_documents is `text`, so no request shape makes PostgREST or Postgres cast a hash before the function's own checks.
// A wrong shape is answered with a fixed word (`bad_request`, `method_not_allowed`) and no answer holds the hash. Needs the stack of the other *.int tests. Synthetic data only; a failure message never prints a hash.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World;
const H = createHash('sha256').update('wrong-shape-file').digest('hex');
const url = `${SUPABASE_URL}/rest/v1/rpc/find_duplicate_documents`;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); });
afterAll(async () => { await db?.close(); });
const headers = () => ({ apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${w.O.accessToken}` });
const post = (hashes: unknown) => fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify({ p_hashes: hashes }) });
async function refused(r: Response, word: string) {
  const text = await r.text();
  expect(r.status).toBe(400);
  expect((JSON.parse(text) as { message: string }).message).toBe(word);
  expect(text.includes(H), 'a hash is in the answer').toBe(false);
}

describe('STORY-009 AC-2 SEC-A9-08 a wrong shape of p_hashes never echoes a hash', () => {
  it('STORY-009 SEC-A9-08 a POST with a JSON string instead of an array is bad_request', async () => { await refused(await post(H), 'bad_request'); });
  it('STORY-009 SEC-A9-08 a POST with a JSON object is bad_request', async () => { await refused(await post({ sha256: H }), 'bad_request'); });
  it('STORY-009 SEC-A9-08 a GET with a bare hash in the query string is method_not_allowed', async () => { await refused(await fetch(`${url}?p_hashes=${H}`, { headers: headers() }), 'method_not_allowed'); });
});
