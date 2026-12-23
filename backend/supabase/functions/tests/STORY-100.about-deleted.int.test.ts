// STORY-100 / STORY-051 (LOST-ANSWERS section 2): what get-about-you answers once an under-18 refusal has deleted the account. The app relies on it after a lost answer.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { addMember, buildWorld, call, familyOne, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });

describe('STORY-100 get-about-you for a deleted account', () => {
  it('STORY-100 the old access token gets 401 unauthorized', async () => {
    const stamp = Date.now() % 100000;
    const a = await addMember(db, familyOne(w), { email: `gone-${stamp}@example.test`, name: 'Age Person Gone', sub: `slice3-sub-gone-${stamp}` }, 'member');
    expect((await call('save-about-you', a, { full_name: 'Age Person Gone', date_of_birth: '2012-05-17' })).status).toBe(403);
    const res = await call('get-about-you', a, {});
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });
});
