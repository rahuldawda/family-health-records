#!/usr/bin/env node
// Amendment for STORY-086, after amend-s086-hook-complete-events.mjs. Three new checks of the sign-up hook, from the reviews of that change by the qa-lead and security (31 Dec 2026):
// the Google subject must belong to the claim of this very email (a subject that has a claim under another email does not help), an empty subject never matches a claim with an empty one,
// and an email in capitals finds its claim. No check that exists changes.
//
//   node docs/testing/s5-protected-amendments/amend-s086-hook-own-claim.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s086-hook-own-claim.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'backend/supabase/tests/STORY-086_invite_only.test.sql';
const event = (email, sub) => `'{"user":{"email":"${email}","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"${sub}"}}}'::jsonb`;
const refused = (email, sub, name) => `select is(public.hook_before_user_created(${event(email, sub)}) #>> '{error,http_code}', '403', '${name}');\n`;
const AFTER = "'STORY-086 AC3 the hook refuses a claim that has expired');\n";

const EDITS = [
  ['select plan(66);', 'select plan(69);'],
  [AFTER, `${AFTER}${refused('hookok@example.test', 'sub-lateclaim', 'STORY-086 E a Google subject whose claim is for another email is rejected')}`
    + "insert into public.invite_claims (email, invite_id, expires_at, google_sub) values ('nosub@example.test', '00000000-0000-0000-0000-0000000000d1', now() + interval '10 minutes', '');\n"
    + refused('nosub@example.test', '', 'STORY-086 E an empty subject is rejected, also when the claim has an empty one')
    + `select is(public.hook_before_user_created(${event('HookOK@Example.Test', 'sub-hookok')}), '{}'::jsonb, 'STORY-086 the hook finds the claim of an email written in capitals');\n`],
];

const before = readFileSync(resolve(root, FILE), 'utf8');
let text = before;
for (const [from, to] of EDITS) {
  if (text.includes(to)) continue;
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${FILE}: expected the old text once, found it ${found} times: ${from}\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (text === before) { process.stdout.write('already applied\n'); process.exit(0); }
if (!check) writeFileSync(resolve(root, FILE), text);
process.stdout.write(`${check ? 'would change' : 'changed'} ${FILE}\n`);
