#!/usr/bin/env node
// Amendment for STORY-086 (a changed input of a sign-in check, so it needs the qa-lead). The sign-up hook refuses an event for any of: another provider than Google, no Google subject,
// no live claim, a claim made for another subject. Six checks sent an event that broke two or more of these at once, so each of them stayed green when the rule it names was taken out of the hook:
// the stranger, provider "apple", no provider, the used invite and the expired invite. Each now sends a complete event in which only the named thing is wrong. The expected answers do not change.
// One check is new: a claim that has itself expired, asked of the hook (until now only of app.has_live_claim).
//
//   node docs/testing/s5-protected-amendments/amend-s086-hook-complete-events.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s086-hook-complete-events.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'backend/supabase/tests/STORY-086_invite_only.test.sql';
const google = (name) => `{"user":{"email":"${name}@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-${name}"}}`;
const refused = (event) => `select is(public.hook_before_user_created('${event}'::jsonb) #>> '{error,http_code}', '403', `;
const said = (event) => `select ok(public.hook_before_user_created('${event}'::jsonb) #>> '{error,message}' like '%invite_only%', `;
const EXPIRED_INVITE = "'STORY-086 AC4 the hook refuses a claim whose invite expired');\n";

const EDITS = [
  ['select plan(65);', 'select plan(66);'],
  ["  ('oldlive@example.test', '00000000-0000-0000-0000-0000000000d3', now() + interval '10 minutes');\n",
    "  ('oldlive@example.test', '00000000-0000-0000-0000-0000000000d3', now() + interval '10 minutes'),\n  ('lateclaim@example.test', '00000000-0000-0000-0000-0000000000d1', now() - interval '1 second');\n"],
  [`${refused('{"user":{"email":"stranger@example.test"},"metadata":{}}')}'STORY-086 AC1 the hook rejects a stranger`, `${refused(`${google('stranger')},"metadata":{}}`)}'STORY-086 AC1 the hook rejects a stranger`],
  [said('{"user":{"email":"stranger@example.test"},"metadata":{}}'), said(`${google('stranger')},"metadata":{}}`)],
  [refused('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"apple"}}}'), refused(`${google('hookok').replace('google', 'apple')}}`)],
  [refused('{"user":{"email":"hookok@example.test"}}'), refused('{"user":{"email":"hookok@example.test","user_metadata":{"provider_id":"sub-hookok"}}}')],
  [refused('{"user":{"email":"usedlive@example.test"}}'), refused(`${google('usedlive')}}`)],
  [`${refused('{"user":{"email":"oldlive@example.test"}}')}${EXPIRED_INVITE}`,
    `${refused(`${google('oldlive')}}`)}${EXPIRED_INVITE}${refused(`${google('lateclaim')}}`)}'STORY-086 AC3 the hook refuses a claim that has expired');\n`],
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
