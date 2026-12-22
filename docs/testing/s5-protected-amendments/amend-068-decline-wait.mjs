#!/usr/bin/env node
// Flake fix in ONE PROTECTED e2e line (qa-lead, 22 Dec 2026), no change of intent. STORY-068 AC7 clicks "Decline" and reads leave_requests at once. The click returns when the event is sent, not when the
// server has answered, so on Firefox in CI the read sometimes still sees 'pending' (run 50924058119, shard 3/5; also #94, #99, #101). Unlike the neighbouring AC1/AC3 and AC10 checks, nothing on screen is
// waited for first. The same equality is now polled (default 5 s), so it passes as soon as the row is 'declined' and fails, with the same expected value, when it never is. No assertion is weakened.
//
//   node docs/testing/s5-protected-amendments/amend-068-decline-wait.mjs --check
//   node docs/testing/s5-protected-amendments/amend-068-decline-wait.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-068-leave-group.spec.ts';
const old = "expect(await leavers()).toEqual([['declined']]);";
const neu = "await expect.poll(leavers).toEqual([['declined']]);";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
