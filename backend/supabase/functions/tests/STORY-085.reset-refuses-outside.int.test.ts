// STORY-085 harness safety (security SR4): a tunnel on 127.0.0.1 passes the address check, so resetSql itself refuses a database that holds an
// account that is not a test account, and removes nothing. Needs `supabase start`. The outside address is made up (the reserved domain `.invalid`).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DB_URL } from '../../../../e2e/support/flow.ts';
import { psqlDb, resetSql, type Db } from '../../../../e2e/support/seed.ts';
import { freshFamily, openDb, requireEnv } from './helpers/flow.ts';

const OUTSIDE = '00000000-0000-0000-0000-00000000dead';
const EMAIL = 'outside-person@not-a-test.invalid';
const COUNTS = 'select (select count(*) from auth.users), (select count(*) from public.accounts), (select count(*) from public.profiles), (select count(*) from public.groups)';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
// after each case: the next one starts with a reset, which would refuse
afterEach(async () => { await db?.exec(`delete from auth.users where id = '${OUTSIDE}'`); });
afterAll(async () => { await db?.close(); });

// The check arrives with docs/testing/s5-protected-amendments/amend-release-safety-sr.mjs; scripts/ci/local-only.test.mjs then requires it.
describe.skipIf(!resetSql().includes('reset refused'))('STORY-085 the reset refuses a database with real accounts', () => {
  const connectors: Array<[string, () => Db]> = [['openDb', () => db], ['psqlDb', () => psqlDb(DB_URL)]];
  it.each(connectors)('STORY-085 %s: nothing is removed and the message holds no address', async (_name, connect) => {
    await freshFamily(db);
    await db.exec(`insert into auth.users (id, email) values ('${OUTSIDE}', '${EMAIL}') on conflict (id) do nothing`);
    const before = await db.rows(COUNTS);
    const error = await Promise.resolve()
      .then(() => connect().exec(resetSql()))
      .then(() => null, (e: Error) => e);
    expect(error?.message).toContain('reset refused');
    expect(error?.message).not.toContain('@');
    expect(await db.rows(COUNTS)).toEqual(before);
  });
});
