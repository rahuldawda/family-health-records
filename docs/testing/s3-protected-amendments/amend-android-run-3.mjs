#!/usr/bin/env node
// Android e2e run 3 amendment (android-qa, 20 Dec 2026) to the harness seed e2e/support/seed-slice3.ts, for the qa-lead and team lead to apply.
// Source: PR #13 run 50609486724: STORY-062-transfer-ownership fails in sign-in-as with "home-title is visible"; the screen is SI-1 with "You need internet to sign in".
// The identity link is NOT the problem: the app received fhr-e2e://identity (the log line says parsed=origin_not_allowed, which is only the invite-link check; AppRoot
// then hands fhr-e2e:// links to handleStandinLink), and STORY-085 and the STORY-100 flows switch identity the same way. The seeded OWNER is what cannot sign in:
// its auth.users row was made by SQL with only (id, email). See the comment the edit adds. Not run: no emulator, Docker or Auth server in the QA container.
//
//   node docs/testing/s3-protected-amendments/amend-android-run-3.mjs --check          # every old text must occur exactly once; writes nothing
//   node docs/testing/s3-protected-amendments/amend-android-run-3.mjs                  # apply
//   node ... --root <dir>                                                              # apply to another checkout (a scratch copy), for trying it
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

// Each edit: the file, why, the exact old text (must occur once) and the new text. Edits to one file apply in order.
const edits = [
 {
  "file": "e2e/support/seed-slice3.ts",
  "note": "a SQL-made auth user must look like one GoTrue made: instance_id, aud, role, empty token and change strings, app metadata, timestamps, and an identity row with timestamps (GoTrue internal/models/user.go and identity.go: plain string and time.Time fields)",
  "old": "export const ownerIdentitySql = () => `\n  update auth.users set email = '${IDENTITIES.owner.email}', email_confirmed_at = now() where id = '${IDS.owner}';\n  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at)\n  values ('${IDENTITIES.owner.sub}', '${IDS.owner}',\n          jsonb_build_object('sub', '${IDENTITIES.owner.sub}', 'email', '${IDENTITIES.owner.email}', 'email_verified', true), 'google', now());`;\n",
  "new": "export const ownerIdentitySql = () => `\n  update auth.users set\n    instance_id = '00000000-0000-0000-0000-000000000000', aud = 'authenticated', role = 'authenticated',\n    email = '${IDENTITIES.owner.email}', email_confirmed_at = now(), is_sso_user = false,\n    confirmation_token = '', recovery_token = '', email_change_token_current = '', email_change_token_new = '', email_change = '',\n    phone_change_token = '', phone_change = '', reauthentication_token = '',\n    raw_app_meta_data = '{\"provider\": \"google\", \"providers\": [\"google\"]}'::jsonb,\n    raw_user_meta_data = jsonb_build_object('name', '${IDENTITIES.owner.name}', 'email', '${IDENTITIES.owner.email}'),\n    created_at = coalesce(created_at, now()), updated_at = now()\n  where id = '${IDS.owner}';\n  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)\n  values ('${IDENTITIES.owner.sub}', '${IDS.owner}',\n          jsonb_build_object('sub', '${IDENTITIES.owner.sub}', 'email', '${IDENTITIES.owner.email}', 'email_verified', true), 'google', now(), now(), now());`;\n"
 },
 {
  "file": "e2e/support/seed-slice3.ts",
  "note": "comment: why",
  "old": " * (resetSql deletes every @example.test auth user, and the identity row goes with it.) The owner's age is already confirmed by seedFamilySql (slice 2 amendment).\n */",
  "new": " * (resetSql deletes every @example.test auth user, and the identity row goes with it.) The owner's age is already confirmed by seedFamilySql (slice 2 amendment).\n * Why every column below is set (android run 12): seedFamilySql inserts only (id, email), and GoTrue's own queries need more of that row. It looks a user up\n * with `instance_id = <nil uuid>` (models.FindUserByID) and scans aud, role and the five token and change columns into plain Go strings and the dates into\n * time.Time, so a row with NULLs there cannot be read: the sign-in answers an HTTP 5xx, which supabase-js raises as AuthRetryableFetchError and the app shows\n * as \"You need internet to sign in\". Users made by GoTrue itself (joinThroughFlow) always have these values.\n */"
 }
];

let failed = false;
const byFile = new Map();
for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
const results = [];
for (const [file, list] of byFile) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of list) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`FAIL ${file}: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))}\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  results.push([file, text, list.length]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text, n] of results) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${file} (${n} change${n > 1 ? 's' : ''})\n`);
  if (!check) writeFileSync(resolve(root, file), text);
}
process.stdout.write(check ? 'All old texts found exactly once. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
