#!/usr/bin/env node
// Amendment to ONE PROTECTED spec (qa-lead, 22 Dec 2026, fast path: a test race): STORY-073 W-2 ("a tab change ... without reloading the family data") counts every GET to /rest/v1/ from the moment its
// listener is attached, and attaches it right after calmAs() returns. calmAs() only waits for the Calm tab bar, so the first page load can still be reading (profiles, memberships, the account) when the counter
// starts; those late reads are counted as "a family read on a tab tap". It failed on unrelated branches (A8 chromium, A11 firefox, B7, B8), and passes on a re-run.
// Fix: let the first load finish (network idle) before the counter starts. The assertion is unchanged: after that point a tab tap must read nothing (reads is still expected to be 0). One inserted line.
//   node docs/testing/s5-protected-amendments/amend-073-w2-settle.mjs --check
//   node docs/testing/s5-protected-amendments/amend-073-w2-settle.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'e2e/web/STORY-073-large-text.spec.ts';
const OLD = "    await calmAs(page, 360, 800, 100);\n    let reads = 0;";
const NEW = "    await calmAs(page, 360, 800, 100);\n    await page.waitForLoadState('networkidle'); // the first load's reads (family, profiles, account) finish before the counter starts\n    let reads = 0;";
const text = readFileSync(resolve(root, F), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${F}: the old text occurs ${n} times, not once (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${F}\n`);
