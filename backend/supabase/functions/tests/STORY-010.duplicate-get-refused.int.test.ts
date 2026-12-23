// STORY-009 AC-2 and SEC-A9-08 (S5-A9): POST only is a SERVER rule. PostgREST serves a STABLE function over GET with the arguments in the query string, where gateways log them;
// find_duplicate_documents reads the GUC `request.method` and refuses GET (and HEAD, in SQL; PostgREST 16.8 answers an RPC HEAD with 200 and no body) with the fixed word `method_not_allowed`. Needs the stack of the other *.int tests. Synthetic data only.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World;
const H = createHash('sha256').update('get-refused-file').digest('hex');
const url = `${SUPABASE_URL}/rest/v1/rpc/find_duplicate_documents`;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); });
afterAll(async () => { await db?.close(); });
const headers = () => ({ apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${w.O.accessToken}` });

describe('STORY-009 AC-2 the duplicate check answers POST only', () => {
  it('STORY-009 AC-2 a GET with the hash in the query string is refused with a fixed word and no hash in the answer', async () => {
    const r = await fetch(`${url}?p_hashes=${encodeURIComponent(`{${H}}`)}`, { headers: headers() }); const text = await r.text();
    expect(r.status).toBeGreaterThanOrEqual(400); expect(r.status).toBeLessThan(500); expect(text).toContain('method_not_allowed'); expect(text.includes(H), 'a hash is in the answer').toBe(false);
  });
  it('STORY-009 AC-2 a POST with the hash in the body still works', async () => {
    const r = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify({ p_hashes: [H] }) }); expect(r.status).toBe(200); expect(await r.json()).toEqual({ matches: [] });
  });
});
