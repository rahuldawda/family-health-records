#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 23 Dec 2026), S5-B8, for qa-lead approval: PR #114, job 158227216425 (f19bb00). Timeout and speed only.
// STORY-028-health-summary, SC-13: after "Show all" has opened both lists of the person with many values, the page is about 15 cards long (each 173 dp at 1x). The flow scrolls UP to `whose-button` with the default
// speed (40) and a 30 s limit: the log shows 13 tries of about 2.3 s each, all "not found", and the dump taken 3 s after the failure has the page AT THE TOP with `whose-button` first in it. The limit ran out one
// swipe before the top, at font scale 1.0 and again at 2.0. The step now swipes faster (speed 90) and may take 120 s. Nothing else changes; the first scroll to `whose-button` (SC-11) is not touched.
//
//   node docs/testing/s5-protected-amendments/amend-b8-android-scroll-up-long-page.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-android-scroll-up-long-page.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-028-health-summary.yaml';
const old = '# SC-13 one person: back to the owner\'s own person, and not one card of the other person is left\n- scrollUntilVisible:\n    element:\n      id: whose-button\n    direction: UP\n    timeout: 30000\n';
const neu = '# SC-13 one person: back to the owner\'s own person, and not one card of the other person is left\n# the page is about 15 cards long here: a faster swipe and a longer limit, the top is reached after 13 tries or more\n- scrollUntilVisible:\n    element:\n      id: whose-button\n    direction: UP\n    speed: 90\n    timeout: 120000\n';
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
