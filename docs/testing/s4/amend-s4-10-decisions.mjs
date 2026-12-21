#!/usr/bin/env node
// Amendment to PROTECTED S4-10 tests (qa-lead, 20 Dec 2026), applying the team lead's decisions on the compliance review (scratchpad compliance-s4-10.md):
//   Q3 a sole owner who still looks after people with a live consent is refused with `managed_profiles_remain` (core, Edge Function and screen cases; the database cases are the new file
//      backend/supabase/tests/STORY-088_managed_profiles_remain.test.sql, which needs no amendment);
//   Q5 the screen follows CONSENT.md C9 (7, 23 and 30 days; "reports", never "papers"; the sentence about consent recorded for others);
//   Q6 the sign-in screen shows the last day to change one's mind first: "deleted by <+23d>. You can keep it until <+7d>.", and "fully deleted by <+30d>" once locked.
// Q1, Q2 and Q4 need no assertion change (the tests already keep the consent records, write the tombstone before the purge, and allow due_by and channel on the request row).
//
//   node docs/testing/s4/amend-s4-10-decisions.mjs --check
//   node docs/testing/s4/amend-s4-10-decisions.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const PENDING_START = "describe('STORY-088 AC12 the one screen at sign-in'";
const PENDING = `describe('STORY-088 AC12 the one screen at sign-in: the day to change your mind comes first (decision Q6)', () => {
  const S = { deleteBy: '2027-01-12T10:00:00.000Z', cancelUntil: '2026-12-27T10:00:00.000Z', backupsGoneBy: '2027-01-19T10:00:00.000Z' };
  it('STORY-088 AC12 under 7 days: "Your account will be deleted by <+23d>. You can keep it until <+7d>." and the "Keep my account" button, from the dates of the server', () => {
    const html = render(<DeletionPendingScreen {...S} canKeep onKeep={noop} onSignOut={noop} />);
    expect(html).toContain('Your account will be deleted by 12 Jan 2027');
    expect(html).toContain('You can keep it until 27 Dec 2026');
    expect(html).not.toMatch(/is being deleted on/);
    expect(html).toMatch(/data-testid="pending-keep"[^>]*>(?:<[^>]*>)*[^<]*Keep my account/);
    expect(html).not.toMatch(/\\d{4}-\\d{2}-\\d{2}T/);
  });
  it('STORY-088 AC12 the dates follow the server: other dates give other text', () => {
    const html = render(<DeletionPendingScreen deleteBy="2027-03-01T10:00:00.000Z" cancelUntil="2027-02-07T10:00:00.000Z" backupsGoneBy="2027-03-08T10:00:00.000Z" canKeep onKeep={noop} onSignOut={noop} />);
    expect(html).toContain('deleted by 1 Mar 2027');
    expect(html).toContain('keep it until 7 Feb 2027');
  });
  it('STORY-088 AC12 from day 8 there is no "Keep my account" and no date to change your mind: "deleted by <+23d>" and "fully deleted by <+30d>", and the way out', () => {
    const html = render(<DeletionPendingScreen {...S} canKeep={false} onKeep={noop} onSignOut={noop} />);
    expect(html).toContain('Your account will be deleted by 12 Jan 2027');
    expect(html).toContain('fully deleted by 19 Jan 2027');
    expect(html).not.toMatch(/Keep my account|keep it until|27 Dec 2026/);
    expect(html).not.toMatch(/data-testid="pending-keep"/);
    expect(html).toMatch(/data-testid="pending-signout"/);
  });
  it('STORY-088 AC12 and no group data: the screen has no tabs, no names, no reports, nothing but the sentences and the way out', () => {
    const html = render(<DeletionPendingScreen {...S} canKeep onKeep={noop} onSignOut={noop} />);
    expect(html).not.toMatch(/data-testid="(home|reports|more|nav|tab)[^"]*"/i);
    expect((html.match(/<button/g) ?? []).length).toBeLessThanOrEqual(2);
  });
});
`;
const MANAGED = `
describe('STORY-088 AC10 a sole owner who looks after people is told to hand them over or withdraw first (decision Q3)', () => {
  it('STORY-088 AC10 the "managed" step says how many people, with one way forward and no delete button', () => {
    const two = screen('managed', { count: 2 });
    expect(two).toContain('You look after 2 people in this family. Hand each one over or withdraw their consent first.');
    expect(two).toMatch(/data-testid="delete-managed-open"[^>]*>(?:<[^>]*>)*[^<]*(People|Family)/);
    expect(two).not.toMatch(/data-testid="delete-start"|data-testid="delete-confirm"/);
    expect(screen('managed', { count: 1 })).toContain('You look after 1 person in this family.');
  });
  it('STORY-088 AC10 the managed step shows no name and no technical code', () => {
    const html = screen('managed', { count: 3 });
    expect(html).not.toMatch(/managed_profiles_remain|409|undefined|null/);
  });
});
`;

const uiEdits = [
  ["    expect(html).toMatch(/own (papers|reports) are removed/);", "    expect(html).toMatch(/Your own reports are removed/);\n    expect(html).not.toMatch(/papers/i);"],
  ["    expect(html).toMatch(/added for other people stay with them/);", "    expect(html).toMatch(/Reports you added for other people stay with them/);"],
  ["    expect(html).toMatch(/30 days/);",
   "    expect(html).toContain('Your data is removed within 23 days');\n    expect(html).toContain('every backup copy is gone within 30 days');\n    expect(html).toContain('You can change your mind for 7 days');\n" +
   "    expect(html).toMatch(/Consent you recorded for someone else stays with that person, without your name/);"],
  ["//   DeletionPendingScreen { deleteOn: ISO string from the server, canKeep: boolean, onKeep, onSignOut }",
   "//   DeletionPendingScreen { deleteBy, cancelUntil, backupsGoneBy: ISO strings from the server, canKeep: boolean, onKeep, onSignOut }   (step 'managed' with count: S4-10 decision Q3; testid delete-managed-open)"],
];
const edit = (file, edits, tail) => ({ file, edits, tail });
const jobs = [
  edit('apps/web/test/STORY-088.delete-account-screen.test.tsx', uiEdits, MANAGED),
  edit('apps/mobile/test/STORY-088.delete-account-screen.test.tsx', uiEdits, MANAGED),
  edit('packages/core/test/STORY-088.request-flow.test.ts', [
    ["  it('STORY-088 AC10 the owner of a family with other members: owner_must_transfer,",
     "  it('STORY-088 AC10 a sole owner who still looks after people (decision Q3): managed_profiles_remain with the number, nothing wiped, nobody signed out', async () => {\n" +
     "    const w = ports({ answer: { status: 409, body: { error: 'managed_profiles_remain', count: 2 } } });\n" +
     "    expect(await requestAccountDeletion(w.p as never, 'app')).toEqual({ ok: false, code: 'managed_profiles_remain', count: 2 });\n" +
     "    expect(w.calls).toEqual(['request:app']);\n" +
     "  });\n\n" +
     "  it('STORY-088 AC10 managed_profiles_remain without a usable number is still that code, with count 0 never guessed as a success', async () => {\n" +
     "    const w = ports({ answer: { status: 409, body: { error: 'managed_profiles_remain' } } });\n" +
     "    const r = await requestAccountDeletion(w.p as never, 'app');\n" +
     "    expect(r).toMatchObject({ ok: false, code: 'managed_profiles_remain' });\n" +
     "    expect(w.calls).toEqual(['request:app']);\n" +
     "  });\n\n" +
     "  it('STORY-088 AC10 the owner of a family with other members: owner_must_transfer,"],
    ["{ ok: false, code: 'owner_must_transfer' | 'offline' | 'failed' }", "{ ok: false, code: 'owner_must_transfer' | 'managed_profiles_remain' (+ count) | 'offline' | 'failed' }"],
  ]),
  edit('backend/supabase/functions/tests/STORY-088.delete-account.int.test.ts', [
    ["  it('STORY-088 AC10 an owner who is alone in the family may ask', async () => {",
     "  it('STORY-088 AC10 a sole owner who still looks after a person with a live consent is refused: 409 managed_profiles_remain with the count only, no request, consent untouched (decision Q3)', async () => {\n" +
     "    await db.exec(`delete from public.memberships where group_id = '${w.g2}' and account_id = '${w.M2.userId}'`);\n" +
     "    await db.exec(`insert into public.consent_text_versions (kind, text_version) values ('managed_adult', 'managed-985a8bdb') on conflict do nothing`);\n" +
     "    await db.exec(`insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship) values ('00000000-0000-0000-0000-0000000000d1', '${w.g2}', null, 'Dora Dependant', '1948-02-02', '${w.O2.userId}', 'parent')`);\n" +
     "    await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values ('${w.O2.userId}', '00000000-0000-0000-0000-0000000000d1', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', now())`);\n" +
     "    const r = await request(w.O2, { channel: 'web' });\n" +
     "    expect([r.status, await r.json()]).toEqual([409, { error: 'managed_profiles_remain', count: 1 }]);\n" +
     "    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.O2.userId}'`)).toBe(0);\n" +
     "    expect(await count(`select count(*) from public.consent_records where account_id = '${w.O2.userId}' and subject_profile_id is null and withdrawn_at is null`)).toBe(2);\n" +
     "  });\n\n" +
     "  it('STORY-088 AC10 an owner who is alone in the family may ask', async () => {"],
  ]),
];

const problems = [];
const texts = jobs.map((j) => {
  let text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  if (j.tail) {
    const a = text.indexOf(PENDING_START); const b = a < 0 ? -1 : text.indexOf('\n});\n', a);
    if (a < 0 || b < 0) problems.push(`${j.file}: the sign-in describe block was not found`);
  }
  return text;
});
if (problems.length) { process.stderr.write(problems.join('\n') + '\nNothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  if (j.tail) {
    const a = text.indexOf(PENDING_START); const b = text.indexOf('\n});\n', a) + '\n});\n'.length;
    text = text.slice(0, a) + PENDING + text.slice(b) + j.tail;
  }
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
