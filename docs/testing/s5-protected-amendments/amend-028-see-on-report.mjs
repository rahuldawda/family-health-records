#!/usr/bin/env node
// qa-lead amendment for STORY-028 AC-8, "See on report" on the Home cards. Not applied by its author.
//   node docs/testing/s5-protected-amendments/amend-028-see-on-report.mjs --check   # report only
//   node docs/testing/s5-protected-amendments/amend-028-see-on-report.mjs           # apply (team lead), with the build of AC-8
//
// The protected spec held "See on report" off the cards until it was built (contract S5-B8 question 6). AC-8 builds it: every card whose source is not
// deleted has its own button "summary-see-<code>" after the card link; a card whose source is deleted has none. Nothing else is taken away.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const check = process.argv.includes('--check');
const root = fileURLToPath(new URL('../../../', import.meta.url));
const SPEC = 'e2e/web/STORY-028-health-summary.spec.ts';

/** [old, new], each old exactly once in the spec */
const edits = [
  ['focus on the same card; no "See on report" is drawn on a card yet\'', 'focus on the same card; the card has its own "See on report"\''],
  ["  await expect(page.getByText(/see on report/i)).toHaveCount(0);\n  await T(page, 'summary-card-LDL_C').click();",
    "  await expect(T(page, 'summary-see-LDL_C')).toHaveText('See on report');\n  await T(page, 'summary-card-LDL_C').click();"],
  ["  await expect(T(page, 'summary-card-HDL_C')).toHaveAttribute('aria-label', /, unverified$/);\n",
    "  await expect(T(page, 'summary-card-HDL_C')).toHaveAttribute('aria-label', /, unverified$/);\n  await expect(T(page, 'summary-see-HDL_C')).toHaveText('See on report');\n  await expect(T(page, 'summary-see-TG'), 'its report was deleted: there is nothing to see').toHaveCount(0);\n"],
  ['STORY-028 keyboard: Tab reaches each card exactly once, then Show all', 'STORY-028 keyboard: Tab reaches each card and its "See on report" exactly once, then Show all'],
  ["[...(TRENDS_BUILT ? s.out.map((c) => `summary-card-${c.code}`) : []), 'summary-out-more', ...(TRENDS_BUILT ? s.latest.map((c) => `summary-card-${c.code}`) : []), 'summary-latest-more'];",
    "[...s.out.flatMap((c) => [...(TRENDS_BUILT ? [`summary-card-${c.code}`] : []), `summary-see-${c.code}`]), 'summary-out-more', ...s.latest.flatMap((c) => [...(TRENDS_BUILT ? [`summary-card-${c.code}`] : []), `summary-see-${c.code}`]), 'summary-latest-more'];"],
];

let text = readFileSync(root + SPEC, 'utf8');
const problems = [];
for (const [from, to] of edits) {
  const found = text.split(from).length - 1;
  if (found !== 1) problems.push(`${SPEC}: expected 1, found ${found}: ${JSON.stringify(from.slice(0, 90))}`);
  else text = text.split(from).join(to);
}
if (problems.length) {
  process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`);
  process.exit(1);
}
if (check) process.stdout.write(`check ok: ${edits.length} edits in 1 file would apply\n`);
else {
  writeFileSync(root + SPEC, text);
  process.stdout.write(`applied: ${edits.length} edits in 1 file\n`);
}
