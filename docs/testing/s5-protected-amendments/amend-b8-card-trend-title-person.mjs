#!/usr/bin/env node
// Amendment to ONE PROTECTED STORY-028 file (S5-B8), from the web-qa review of PR #114 (23 Dec 2026). CHANGED ASSERTIONS, both stricter: the qa-lead approves it.
//   e2e/web/STORY-028-health-summary.spec.ts
//   1. "pressing a card opens that test's trend" only looked for `trend-chart-1`: a card that opened ANOTHER test's trend passed (proved by mutation, web unit 60/60 green too).
//      It now asserts the trend's title and the person line, for a person who is not the signed-in one, so another test or the owner's own trend fails it (contract SC-15).
//   2. The privacy test allowed `GET lab_values?select=profile_id` from an earlier core API. The summary's counts come from `trends_counts` (POST), so any read of lab_values is now a violation.
//      The two header comment lines that described that GET are replaced.
//
//   node docs/testing/s5-protected-amendments/amend-b8-card-trend-title-person.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-card-trend-title-person.mjs
//   node ... --root <dir>     apply to another checkout (a scratch copy)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/web/STORY-028-health-summary.spec.ts';

// [old, new]: each old text must occur exactly once
const edits = [
  [
    "// Needs from the build, beyond the contract (the builder's report lists them): the summary reads the pending count with a GET on lab_values?select=profile_id... (core's summary API), which this file allows.\n",
    "// The waiting and report counts come from `trends_counts` (POST): the page reads lab_values nowhere, and the privacy test below says so.\n",
  ],
  [
    `  w = await seedSummaryWorld(db());
  await open(page, 'owner');
  await expect(page.getByText(/see on report/i)).toHaveCount(0);
  await T(page, 'summary-card-LDL_C').click();
  await expect(T(page, 'trend-chart-1')).toBeVisible();
  await T(page, 'trend-back').click();`,
    `  w = await seedSummaryWorld(db(), { with: ['change'] });
  await open(page, 'owner', { id: w.people.change!, name: NAMES.change });
  await expect(page.getByText(/see on report/i)).toHaveCount(0);
  await T(page, 'summary-card-LDL_C').click();
  await expect(T(page, 'trend-chart-1')).toBeVisible();
  await expect(T(page, 'trend-title')).toHaveText(nameOf('LDL_C'));
  await expect(T(page, 'trend-person')).toHaveText(\`For \${NAMES.change}\`);
  await T(page, 'trend-back').click();`,
  ],
  [
    "    if (r.url.includes('/rest/v1/lab_values') && !/select=profile_id(&|$)/.test(r.url)) violations.push(`lab_values read beyond a count: ${r.url.split('?')[0]}`);",
    "    if (r.url.includes('/rest/v1/lab_values')) violations.push(`lab_values read: ${r.method} ${r.url.split('?')[0]}`);",
  ],
];

let text = readFileSync(resolve(root, file), 'utf8');
const problems = [];
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) problems.push(`${file}: expected 1 of ${JSON.stringify(from)}, found ${n}`);
  else text = text.replace(from, () => to);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
