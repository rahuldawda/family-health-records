#!/usr/bin/env node
// Amendment to TWO PROTECTED web tests (STORY-025 timeline, STORY-057 report screen). CHANGED ASSERTIONS: needs qa-lead.
// S5-A11 mounts the ways from Reports into Values to check (QA plan S5-A11; docs/design/contracts/S5-B9.md, the "Values waiting chip" row):
//  - STORY-025: someone who can answer the check now reads "<n> to check" on the row instead of "Values waiting" (the owner; one value of that report waits).
//  - STORY-057: a report with a waiting value now has "Check values" (report-check) for someone who can answer, so it is no longer a control "that does not exist yet" and it is a Tab stop, directly under the values line: before "See on report" and the download button.
// Apply together with that product change (commit b9515eb9 or later on feat/s5-b9-followups); it fails without it.
//
//   node docs/testing/s5-protected-amendments/amend-b9-values-to-check.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-values-to-check.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? resolve(argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const files = {
  'e2e/web/STORY-025-timeline.spec.ts': [
    ["toContainText('Values waiting');", "toContainText('1 to check');"],
    ['.*2 out of range.*values waiting/i);', '.*2 out of range.*1 to check/i);'],
  ],
  'e2e/web/STORY-057-report-screen.spec.ts': [
    ['edit, change type, check values, thumbnails', 'edit, change type, thumbnails'],
    ['/change type/i, /check (values|them)/i, /move to trash/i', '/change type/i, /move to trash/i'],
    ["`report-value-see-${valueId}`, 'report-open']);", "'report-check', `report-value-see-${valueId}`, 'report-open']);\n    await expect(page.getByRole('button', { name: 'Check values' })).toHaveCount(1);"],
  ],
};
const problems = [];
const results = [];
for (const [file, edits] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) problems.push(`${file}: expected 1 of ${JSON.stringify(from)}, found ${n}`);
    else text = text.replace(from, () => to);
  }
  results.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of results) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
