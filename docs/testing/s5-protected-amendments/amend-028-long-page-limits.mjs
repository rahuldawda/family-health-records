#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-028), team lead fast path: longer limits for the scrolls, nothing else (24 Dec 2026).
// Cause (PR 170, job 159165105769, 200% text): after "Show all" the page is about 15 tall cards long. Thirteen slow swipes used up the 30 s limit; the screen dump taken just after shows the button
// ("Show all 8") arriving at the bottom edge, 26 dp of it in view. The hierarchy check that followed read the half-shown button, so its "at least 56 dp tall" line failed for the same reason.
// Every required scroll of this flow now has 120 s (a scroll ends as soon as the element is there, so a pass takes no longer), and the last look upwards gets 30 s instead of 6 s.
// The slow speed stays for the way down, so no element is flung past. No assertion is changed.
//
//   node docs/testing/s5-protected-amendments/amend-028-long-page-limits.mjs --check
//   node docs/testing/s5-protected-amendments/amend-028-long-page-limits.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-028-health-summary.yaml';
const fail = (why) => { process.stderr.write(`${file}: ${why}. Nothing was changed.\n`); process.exit(1); };
if (!existsSync(resolve(root, file))) fail('not found');
const text = readFileSync(resolve(root, file), 'utf8');

let required = 0;
let upwards = 0;
const amended = text.replace(/^- scrollUntilVisible:\n(?: {4}.*\n)+/gm, (step) => {
  if (!step.includes('    optional: true\n')) {
    return step.replace(/^ {4}timeout: (?:15000|30000)$/m, () => { required += 1; return '    timeout: 120000'; });
  }
  if (step.includes('    direction: UP\n')) {
    return step.replace(/^ {4}timeout: 6000$/m, () => { upwards += 1; return '    timeout: 30000'; });
  }
  return step;
});
if (required !== 12 || upwards !== 1) fail(`expected 12 required scrolls and 1 optional look upwards with the old limits, found ${required} and ${upwards}`);
if (check) { process.stdout.write('ok: 12 required scrolls and 1 look upwards are found\n'); process.exit(0); }
writeFileSync(resolve(root, file), amended);
process.stdout.write(`amended ${file}\n`);
