#!/usr/bin/env node
// Amendment to a PROTECTED S4-10 test (qa-lead, 20 Dec 2026), test data only. STORY-088 AC3 says that on request "the user is signed out on all devices", and the security review (L-62-3) has the request delete
// the account's sessions too, so the access token used for the first request is dead for the second (401). The case "asking twice answers the same dates" asked twice with that token. The person now signs in
// again (as in the AC12 cases) and asks with the new session; the assertions (same dates, one request) are unchanged.
//
//   node docs/testing/s4/amend-s4-10-ask-twice.mjs --check
//   node docs/testing/s4/amend-s4-10-ask-twice.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/functions/tests/STORY-088.delete-account.int.test.ts';
const old = "    const b = (await (await request(w.M)).json()) as { requested_at: string };\n    expect(b.requested_at).toBe(a.requested_at);";
const neu = "    const again = await signInAgain(PEOPLE.mina); // the first request signed the person out everywhere (AC3): the second one is made from a new session\n"
  + "    const b = (await (await request(again)).json()) as { requested_at: string };\n    expect(b.requested_at).toBe(a.requested_at);";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
