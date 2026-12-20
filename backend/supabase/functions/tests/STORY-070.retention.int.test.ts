// STORY-070 AC10: the daily retention job deletes activity_log entries older than 12 months (OD-021) and keeps the rest.
// Contract (docs/testing/SLICE3_ACCEPTANCE.md section 3.2): Edge Function `purge-activity-log`, POST with the x-job-secret header, like the
// other JOB_SECRET jobs; answers 200 {"processed": <entries deleted>}; no or a wrong secret gives 401 {"error":"unauthorized"} and deletes
// nothing. It calls public.purge_activity_log(now()), whose boundary is tested exactly in STORY-070_activity_log.test.sql.
// Needs `supabase start` and `supabase functions serve`. Env: SUPABASE_URL, JOB_SECRET (plus the helpers' env).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IDS, freshFamily, openDb, requireEnv, SUPABASE_URL } from './helpers/flow.ts';

const jobSecret = process.env.JOB_SECRET ?? '';
let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); if (!jobSecret) throw new Error('JOB_SECRET must be set'); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

const call = (headers: Record<string, string>) => fetch(`${SUPABASE_URL}/functions/v1/purge-activity-log`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });
const run = () => call({ 'x-job-secret': jobSecret });
const entry = (id: string, at: string, group: string = IDS.group) =>
  db.exec(`insert into public.activity_log (id, group_id, action, at) values ('${id}', '${group}', 'join', ${at})`);
const present = async (id: string) => (await db.rows(`select count(*) from public.activity_log where id = '${id}'`))[0]![0] === '1';
const E = (n: number) => `00000000-0000-0000-0000-00000000e${String(n).padStart(3, '0')}`;

describe('STORY-070 AC10 activity log retention', () => {
  it('STORY-070 AC10 an entry older than 12 months is deleted and one 12 months minus 1 day old is kept', async () => {
    await entry(E(1), `now() - interval '12 months' - interval '1 hour'`);
    await entry(E(2), `now() - interval '12 months' + interval '1 day'`);
    await entry(E(3), `now() - interval '2 days'`);
    const res = await run();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ processed: 1 });
    expect(await present(E(1))).toBe(false);
    expect(await present(E(2))).toBe(true);
    expect(await present(E(3))).toBe(true);
  });

  it('STORY-070 AC10 old entries go from every group, and the count is exact', async () => {
    await db.exec(`insert into public.groups (id, name) values ('00000000-0000-0000-0000-0000000000b7', 'Other family')`);
    await entry(E(4), `now() - interval '400 days'`);
    await entry(E(5), `now() - interval '800 days'`, '00000000-0000-0000-0000-0000000000b7');
    await entry(E(6), `now() - interval '10 days'`, '00000000-0000-0000-0000-0000000000b7');
    expect(await (await run()).json()).toEqual({ processed: 2 });
    expect(await present(E(6))).toBe(true);
  });

  it('STORY-070 AC10 a second run deletes nothing more, and an empty log is fine', async () => {
    expect(await (await run()).json()).toEqual({ processed: 0 });
    await entry(E(7), `now() - interval '500 days'`);
    await run();
    expect(await (await run()).json()).toEqual({ processed: 0 });
  });

  it('STORY-070 AC10 no secret or a wrong secret gives 401 and deletes nothing', async () => {
    await entry(E(8), `now() - interval '500 days'`);
    for (const headers of [{}, { 'x-job-secret': 'wrong' }, { 'x-watchdog-secret': jobSecret }] as Record<string, string>[]) {
      const res = await call(headers);
      expect(res.status, JSON.stringify(Object.keys(headers))).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
    expect(await present(E(8))).toBe(true);
  });

  it('STORY-070 AC10 only POST is accepted', async () => {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/purge-activity-log`, { method: 'GET', headers: { 'x-job-secret': jobSecret } });
    expect(res.status).toBe(405);
  });
});
