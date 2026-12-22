#!/usr/bin/env node
// Fix of ONE PROTECTED pgTAP file (backend-engineer, 22 Dec 2026), test timing only, no change of intent.
// Cause of the flaky "ten an hour" cases (STORY-069 M7, tests 21-23 of STORY-069_remove_member_hardening.test.sql, about 2 runs in 100): the test passes a fixed clock
// of 2026-12-21 10:00 UTC to remove_member. public.rate_limit_hit deletes, with a 2 percent chance on each call, every counter older than a day before the clock it was GIVEN. Any other call in the
// same transaction that uses the real now() (a profile or invite step, the second counter row) therefore sometimes wipes the counter of the fixed clock once real time is more than a day past it
// (it is, since 22 Dec 10:00 UTC), and the ninth removal is let through. The product is right (a fixed window, cleaned relative to the given clock); the fixed date was only "recent" on 21 Dec.
// A clock far in the future is never older than a day than the real one, so the cleanup cannot touch it. The window stays fixed; the removal count is the same ten.
//
//   node docs/testing/s5-protected-amendments/amend-069-rate-window-clock.mjs --check
//   node docs/testing/s5-protected-amendments/amend-069-rate-window-clock.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-069_remove_member_hardening.test.sql';
const old = "perform public.remove_member(p_actor, p_target, '2026-12-21 10:00:00+00');";
const neu = "perform public.remove_member(p_actor, p_target, '2099-01-01 10:00:00+00');";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
