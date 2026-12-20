// Security review H1 of slice 3 PR 3 (docs/security/reviews/slice-3-pr3.md), through REAL Auth: GoTrue writes a row to auth.audit_log_entries for every sign-up and
// sign-in, with the email, the Google name (actor_name) and the IP address; there is no foreign key to auth.users, so deleting the user removes none of it. After an
// under-18 refusal (STORY-100 AC8) and after the slice 2 orphan purge, no row of that account may remain, and no row may hold its email or name. Rows of other people
// stay. Also: auth.flow_state holds nothing for a refused person (the review asked for it to be checked; it should hold none for signInWithIdToken).
// The pgTAP twin with hand-made audit rows is STORY-100_security_pr3.test.sql. Needs `supabase start`, `supabase functions serve`, the stand-in provider and JOB_SECRET.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SUPABASE_URL, mint, openDb, prepare, randomToken, requireEnv, sha256hex, signIn } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { addMember, buildWorld, call, familyOne, type Person, type World } from './helpers/slice3.ts';

const jobSecret = process.env.JOB_SECRET ?? '';
let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); if (!jobSecret) throw new Error('JOB_SECRET must be set'); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec(`delete from public.profiles where full_name like 'Audit %'; delete from auth.users where email like 'audit-%@example.test'`); });

let n = 0;
const person = (): Person => { n += 1; return { email: `audit-${n}-${Date.now() % 100000}@example.test`, name: `Audit Person ${n}`, sub: `slice3-sub-audit-${n}-${Date.now() % 100000}` }; };
const auditRows = async (id: string) => Number((await db.rows(`select count(*) from auth.audit_log_entries where payload->>'actor_id' = '${id}'`))[0]![0]);
const auditHolding = async (text: string) => Number((await db.rows(`select count(*) from auth.audit_log_entries where payload::text like '%${text.replace(/'/g, "''")}%'`))[0]![0]);

describe('H1 the under-18 refusal leaves nothing in Auth\'s audit log', () => {
  it('H1 real sign-in writes audit rows for the account (setup), and after the refusal none remain, none holds the email or the Google name', async () => {
    const p = person();
    const a = await addMember(db, familyOne(w), p, 'member');
    expect(await auditRows(a.userId), 'setup: GoTrue should have audit rows for the account after a real sign-in; if this is 0, audit logging to the database is off and H1 is moot here').toBeGreaterThan(0);
    const before = await db.rows(`select count(*) from auth.audit_log_entries where payload->>'actor_id' = '${w.O.userId}'`);
    const res = await call('save-about-you', a, { full_name: 'Audit Young', date_of_birth: '2012-05-17' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'under_18' });
    expect(await auditRows(a.userId)).toBe(0);
    expect(await auditHolding(p.email)).toBe(0);
    expect(await auditHolding(p.name)).toBe(0);
    expect(await auditHolding(a.userId)).toBe(0);
    expect(await db.rows(`select count(*) from auth.audit_log_entries where payload->>'actor_id' = '${w.O.userId}'`)).toEqual(before);
  });

  it('H1 an adult who saves a valid date keeps their audit rows', async () => {
    const a = await addMember(db, familyOne(w), person(), 'member');
    const rows = await auditRows(a.userId);
    expect((await call('save-about-you', a, { full_name: 'Audit Adult', date_of_birth: '1988-04-09' })).status).toBe(200);
    expect(await auditRows(a.userId)).toBeGreaterThanOrEqual(rows);
  });

  it('H1 a person who is refused leaves nothing in auth.flow_state either', async () => {
    const a = await addMember(db, familyOne(w), person(), 'member');
    await call('save-about-you', a, { full_name: 'Audit Young', date_of_birth: '2012-05-17' });
    expect(await db.rows(`select count(*) from auth.flow_state where user_id = '${a.userId}'`)).toEqual([['0']]);
  });

  it('H1 the audit rows of a handed-over person who is refused are gone too, while the managed profile is kept (decision B)', async () => {
    const [x] = await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', 'Audit Handover', '1950-03-12', '${w.C.userId}', 'parent') returning id`);
    const p = person();
    const a = await addMember(db, familyOne(w), p, 'member', x![0]!);
    expect(await auditRows(a.userId)).toBeGreaterThan(0);
    expect((await call('save-about-you', a, { full_name: 'Audit Handover', date_of_birth: '2012-12-12' })).status).toBe(403);
    expect(await auditRows(a.userId)).toBe(0);
    expect(await auditHolding(p.email)).toBe(0);
    expect(await db.rows(`select account_id is null, date_of_birth::text from public.profiles where id = '${x![0]!}'`)).toEqual([['true', '1950-03-12']]);
  });
});

describe('H1 the orphan purge (slice 2) removes the orphan\'s audit rows too', () => {
  const run = () => fetch(`${SUPABASE_URL}/functions/v1/remove-orphan-auth-users`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-job-secret': jobSecret }, body: '{}' });

  async function orphan(p: Person, id: string) {
    // a person signs in with a claim but never finishes the join: the real flow stops after Auth's sign-in
    await db.exec(`insert into public.invites (group_id, token_hash, role, created_by, expires_at) values ('${w.g1}', sha256(convert_to('${id}', 'UTF8')), 'member', '${w.O.userId}', now() + interval '7 days')`);
    await db.exec('delete from public.rate_limit_hits'); // prepare-invite allows 10 an hour per address; the other files of the run share it
    const nonce = randomToken();
    const token = await mint({ email: p.email, name: p.name, sub: p.sub, nonce: sha256hex(nonce) });
    expect((await prepare(id, token, nonce)).status).toBe(200);
    const s = await signIn(token, nonce);
    expect(s.status).toBe(200);
    return ((await s.json()) as { user: { id: string } }).user.id;
  }

  it('H1 an auth user with no account, older than 24 hours, is removed with its audit rows; a young orphan and a member keep theirs', async () => {
    const old = person();
    const young = person();
    const oldId = await orphan(old, randomToken());
    const youngId = await orphan(young, randomToken());
    expect(await auditRows(oldId), 'setup: real audit rows exist for the orphan').toBeGreaterThan(0);
    const memberRows = await auditRows(w.M.userId);
    await db.exec(`update auth.users set created_at = now() - interval '25 hours' where id = '${oldId}'`);
    const res = await run();
    expect(res.status).toBe(200);
    expect(((await res.json()) as { processed: number }).processed).toBeGreaterThanOrEqual(1);
    expect(await db.rows(`select count(*) from auth.users where id = '${oldId}'`)).toEqual([['0']]);
    expect(await auditRows(oldId)).toBe(0);
    expect(await auditHolding(old.email)).toBe(0);
    expect(await auditHolding(old.name)).toBe(0);
    expect(await auditRows(youngId)).toBeGreaterThan(0);
    expect(await auditRows(w.M.userId)).toBe(memberRows);
  });
});
