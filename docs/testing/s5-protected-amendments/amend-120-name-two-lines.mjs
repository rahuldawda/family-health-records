#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-120 AC3, AC5), team lead fast path: test data only (23 Dec 2026).
// Cause (PR #166, job 159000853384, Chromium): with the wider font of the CI computer "Showing: Venkatanarasimha Subrahmanyam (you)" takes three lines in Calm at 360,
// and a name on three lines is the known limit the design manager accepted. The test is about two lines, so the name is now one that takes two in a narrow and in a
// wide font ("Showing: Ananya" and "Krishnamurthy (you)"). Both assertions stay as they are.
//
//   node docs/testing/s5-protected-amendments/amend-120-name-two-lines.mjs --check
//   node docs/testing/s5-protected-amendments/amend-120-name-two-lines.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-120-person-room.spec.ts';
let text = readFileSync(resolve(root, file), 'utf8');
for (const [old, now] of [
  ["set full_name = 'Venkatanarasimha Subrahmanyam' where", "set full_name = 'Ananya Krishnamurthy' where"],
  ["toContainText('Subrahmanyam')", "toContainText('Krishnamurthy')"],
  ["The name is long enough to wrap in any browser's font.", "The name takes two lines, not three, in a narrow and in a wide font."],
]) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected ${JSON.stringify(old)} exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => now);
}
if (check) { process.stdout.write('ok: each old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
