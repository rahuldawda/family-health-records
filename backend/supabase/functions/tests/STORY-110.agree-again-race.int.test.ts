// STORY-110 AC5, AC9, AC10: two database connections at the same time. pgTAP runs in one session and cannot show this.
// Each case: connection A makes its call and does not commit; connection B's call must WAIT on A's lock (seen in pg_stat_activity); A commits; B then sees what A wrote.
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { DB_URL } from '../../../../e2e/support/flow.ts';
import { buildWorld, type World } from './helpers/slice3.ts';

const PRIVACY = 'privacy-1100aaaa';
const FAMILY_TEXT = 'family-1100bbbb';
const AGREE = `select public.record_my_consent_again('${PRIVACY}', '${FAMILY_TEXT}') as r`;
const DELETE = `select public.request_account_deletion('app') as r`;
const WITHDRAW = `select public.withdraw_my_consent() as r`;

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
const unpublish = () => db.exec(`delete from public.consent_records where text_version in ('${PRIVACY}', '${FAMILY_TEXT}');
  delete from public.consent_text_versions where text_version in ('${PRIVACY}', '${FAMILY_TEXT}')`);

beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 180_000);
beforeEach(async () => {
  await db.exec(`delete from public.deletion_requests`);
  await unpublish();
  // the member holds the earlier consent only, and newer texts are now published
  await db.exec(`update public.consent_records set withdrawn_at = null where account_id = '${w.M.userId}';
    insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', '${PRIVACY}'), ('family_visibility', '${FAMILY_TEXT}')`);
});
// later test files join through the harness's own versions: leave no newer published text behind
afterAll(async () => { if (db) await unpublish(); await db?.close(); });

/** A connection inside an open transaction, acting as the signed-in account. */
async function session(userId: string) {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  await c.query('begin');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: 'authenticated', sub: userId })]);
  await c.query('set local role authenticated');
  return { c, pid: (c as unknown as { processID: number }).processID };
}

async function waitsOnALock(pid: number): Promise<boolean> {
  for (let i = 0; i < 50; i++) {
    const r = await db.rows(`select wait_event_type from pg_stat_activity where pid = ${Number(pid)} and state = 'active'`);
    if (r[0]?.[0] === 'Lock') return true;
    await new Promise((res) => setTimeout(res, 100));
  }
  return false;
}

async function race(first: string, second: string) {
  const a = await session(w.M.userId);
  const b = await session(w.M.userId);
  try {
    const ra = await a.c.query(first);
    let settled = false;
    const pb = b.c.query(second).then(
      (r) => ({ value: r.rows[0]?.r as unknown, error: null as string | null }),
      (e: Error) => ({ value: undefined as unknown, error: e.message }),
    ).finally(() => { settled = true; });
    const waited = await waitsOnALock(b.pid);
    const settledBeforeCommit = settled;
    await a.c.query('commit');
    const rb = await pb;
    await b.c.query(rb.error ? 'rollback' : 'commit');
    return { first: ra.rows[0]?.r as unknown, second: rb, waited, settledBeforeCommit };
  } finally {
    await a.c.end();
    await b.c.end();
  }
}

const count = async (where: string) => Number((await db.rows(`select count(*) from public.consent_records where account_id = '${w.M.userId}' and subject_profile_id is null and ${where}`))[0]![0]);
const liveConsent = () => count(`kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null`);
const newRecords = () => count(`text_version in ('${PRIVACY}', '${FAMILY_TEXT}')`);
const openRequests = async () => Number((await db.rows(`select count(*) from public.deletion_requests where account_id = '${w.M.userId}' and completed_at is null and cancelled_at is null`))[0]![0]);

describe('STORY-110 agreeing again, two connections at once', () => {
  it('STORY-110 AC5 two calls at once write one record per text: the second waits, then writes nothing', async () => {
    const r = await race(AGREE, AGREE);
    expect(r.waited).toBe(true);
    expect(r.settledBeforeCommit).toBe(false);
    expect([r.first, r.second]).toEqual([true, { value: false, error: null }]);
    expect(await newRecords()).toBe(2);
    expect(await count(`text_version = '${PRIVACY}'`)).toBe(1);
  });

  it('STORY-110 AC9 a deletion asked while the agreement is still being written leaves no live record', async () => {
    const r = await race(AGREE, DELETE);
    expect(r.waited).toBe(true);
    expect(r.second.error).toBeNull();
    expect(await newRecords()).toBe(2);
    expect(await liveConsent()).toBe(0);
    expect(await openRequests()).toBe(1);
  });

  it('STORY-110 AC10 an agreement sent while the deletion is still being written is refused', async () => {
    const r = await race(DELETE, AGREE);
    expect(r.waited).toBe(true);
    expect(r.second.error).toBe('deletion_open');
    expect(await newRecords()).toBe(0);
    expect(await liveConsent()).toBe(0);
  });

  it('STORY-110 AC9 a withdrawal sent while the agreement is still being written leaves no live record', async () => {
    const r = await race(AGREE, WITHDRAW);
    expect(r.waited).toBe(true);
    expect(r.second.error).toBeNull();
    expect(await newRecords()).toBe(2);
    expect(await liveConsent()).toBe(0);
  });
});
