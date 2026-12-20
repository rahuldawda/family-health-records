#!/usr/bin/env node
// Edits to PROTECTED test files after the first real CI run of the slice 3 .int files (PR #13, run 50597213259, job `functions`), prepared by the qa-lead on
// 20 Dec 2026. None weakens an assertion; each fixes test plumbing:
//   1. helpers/slice3.ts `restoreWorld`: demote every other member BEFORE restoring the owner (a transfer test leaves another account as owner, so the old
//      order hit memberships_one_owner_per_group), and `joinWithToken` clears public.rate_limit_hits first (prepare-invite allows 10 an hour per address
//      and per subject, and every test in the run shares one address; the helper makes more than 10 joins in a file).
//   2. STORY-065.handover.int.test.ts: since R13 a handover invite needs `handover_email` (400 invalid_email otherwise, checked before the permission
//      checks) and only that Google account may use it. The helper sends the email of the person the test will sign in as; `person()` returns that one
//      fixed identity (the same in every call, one per test: the afterEach deletes it).
//   3. STORY-100.audit-log.int.test.ts: clear rate_limit_hits before the orphan's prepare-invite (same 429).
//   4. e2e/web/STORY-066-create-invite.spec.ts (STORY-065 AC10 via the UI): the screen now asks for the person's email (testid invite-email) before the
//      invite can be made; the test types one.
// Exact text replacements; each old text must occur exactly once in its file or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-ci-run-1.mjs --check
//   node docs/testing/s3-protected-amendments/amend-ci-run-1.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const T = 'backend/supabase/functions/tests/';

const files = [
  {
    path: `${T}helpers/slice3.ts`,
    edits: [
      {
        old: "export async function joinWithToken(person: Person, token: string, groupId: string): Promise<Actor> {\n  const nonce = randomToken();",
        new: "export async function joinWithToken(person: Person, token: string, groupId: string): Promise<Actor> {\n  // prepare-invite allows 10 an hour per address and per subject and every test in a run shares one address: start each join from an empty counter table\n  if (limiterDb) await limiterDb.exec('delete from public.rate_limit_hits');\n  const nonce = randomToken();",
      },
      {
        old: "/** The whole join flow for one person and one raw invite token:",
        new: "let limiterDb: Db | null = null;\n/** The whole join flow for one person and one raw invite token:",
      },
      {
        old: "export async function buildWorld(db: Db): Promise<World> {\n",
        new: "export async function buildWorld(db: Db): Promise<World> {\n  limiterDb = db;\n",
      },
      {
        old: "    update public.memberships set role = 'caregiver' where account_id in ('${w.C.userId}', '${w.O.userId}');\n    update public.memberships set role = 'owner' where account_id = '${w.O.userId}';\n    update public.memberships set role = 'member' where account_id = '${w.M.userId}';\n    update public.memberships set role = 'viewer' where account_id = '${w.V.userId}';\n    update public.memberships set role = 'caregiver' where account_id = '${w.C.userId}';\n",
        new: "    update public.memberships set role = 'caregiver' where account_id = '${w.C.userId}';\n    update public.memberships set role = 'member' where account_id = '${w.M.userId}';\n    update public.memberships set role = 'viewer' where account_id = '${w.V.userId}';\n    update public.memberships set role = 'owner' where account_id = '${w.O.userId}';\n",
      },
    ],
  },
  {
    path: `${T}STORY-065.handover.int.test.ts`,
    edits: [
      {
        old: "let people = 0;\nconst person = (): Person => { people += 1; return { email: `handover-${people}-${Date.now() % 100000}@example.test`, name: `Handover Person ${people}`, sub: `slice3-sub-handover-${people}-${Date.now() % 100000}` }; };",
        new: "// R13: a handover invite is bound to one Google email, so the person a test signs in as is one fixed identity (afterEach removes it) and the helper below types that email.\nconst HANDOVER_EMAIL = 'handover-person@example.test';\nconst person = (): Person => ({ email: HANDOVER_EMAIL, name: 'Handover Person', sub: 'slice3-sub-handover-person' });",
      },
      {
        old: "delete from auth.users where email like 'handover-%@example.test'`);\n  await restoreWorld(db, w);",
        new: "delete from public.invite_claims where email like 'handover-%@example.test'; delete from auth.users where email like 'handover-%@example.test'`);\n  await restoreWorld(db, w);",
      },
      {
        old: "claim_profile_id: profileId, ...extra });",
        new: "claim_profile_id: profileId, handover_email: HANDOVER_EMAIL, ...extra });",
      },
    ],
  },
  {
    path: `${T}STORY-100.audit-log.int.test.ts`,
    edits: [
      {
        old: "    const nonce = randomToken();\n    const token = await mint({ email: p.email, name: p.name, sub: p.sub, nonce: sha256hex(nonce) });\n    expect((await prepare(id, token, nonce)).status).toBe(200);",
        new: "    await db.exec('delete from public.rate_limit_hits'); // prepare-invite allows 10 an hour per address; the other files of the run share it\n    const nonce = randomToken();\n    const token = await mint({ email: p.email, name: p.name, sub: p.sub, nonce: sha256hex(nonce) });\n    expect((await prepare(id, token, nonce)).status).toBe(200);",
      },
    ],
  },
  {
    path: 'e2e/web/STORY-066-create-invite.spec.ts',
    edits: [
      {
        old: "    await picks.click();\n    const { token } = await makeInvite(page, 'member');\n    expect(await db().rows(`select claim_profile_id = '${zed}'",
        new: "    await picks.click();\n    await page.getByTestId('invite-email').fill('zed.elder@example.test'); // R13: the invite is for that Google account only\n    const { token } = await makeInvite(page, 'member');\n    expect(await db().rows(`select claim_profile_id = '${zed}'",
      },
    ],
  },
];

let failed = false;
const out = [];
for (const f of files) {
  const abs = resolve(root, f.path);
  let text = readFileSync(abs, 'utf8');
  for (const e of f.edits) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`FAIL ${f.path}: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 80))}\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  out.push({ abs, text, f });
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const o of out) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${o.f.path} (${o.f.edits.length} changes)\n`);
  if (!check) writeFileSync(o.abs, o.text);
}
process.stdout.write(check ? 'Found once each. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
