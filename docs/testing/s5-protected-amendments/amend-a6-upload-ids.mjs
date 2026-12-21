#!/usr/bin/env node
// Amendment to ONE PROTECTED e2e spec (qa-lead, 21 Dec 2026), S5-A6: the interim add-a-report flow of S5-A3 (test ids upload-open, upload-person-own, upload-person-continue, upload-ready, upload-close) is replaced by the designed flow
// (docs/design/reviews/s5-a6-web-upload.md, F, and docs/testing/s5/S5-A6.md): the entry is `add-report`; the person rows are `upload-person-<profileId>` (radio inputs; the spec learns the owner's profile id from the seed); the next button is
// `upload-continue`; the check screen UP-7 is reached when `upload-save` is visible; the way out of UP-7 and of a refusal is `upload-cancel`. Everything else in the spec stays: the file input is still `upload-file-input`, a refusal is still
// `upload-refused` and carries `data-reason`, the CSP and canary checks and the expected outcomes of every fixture are unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-a6-upload-ids.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a6-upload-ids.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-001-upload-file.spec.ts';
const edits = [
  ["type Outcome = { kind: 'ready' } | ", "let ownProfileId = ''; // the owner's profile, from the seed: the person rows of UP-2 are upload-person-<profileId>\ntype Outcome = { kind: 'ready' } | "],
  ["  await expect(page.getByTestId('upload-open')).toBeEnabled();\n  await page.getByTestId('upload-open').click();\n", "  await expect(page.getByTestId('add-report')).toBeEnabled();\n  await page.getByTestId('add-report').click();\n"],
  ["  await page.getByTestId('upload-person-own').check();\n  await page.getByTestId('upload-person-continue').click();\n  const ready = page.getByTestId('upload-ready');\n",
   "  await page.getByTestId(`upload-person-${ownProfileId}`).check();\n  await page.getByTestId('upload-continue').click();\n  const ready = page.getByTestId('upload-save'); // UP-7, the check screen, is there when Save report is\n"],
  ["  await page.getByTestId('upload-close').click();\n  await expect(page.getByTestId('upload-open')).toBeEnabled();\n", "  await page.getByTestId('upload-cancel').click();\n  await expect(page.getByTestId('add-report')).toBeEnabled();\n"],
  ["await seedFamily(db(), []); });", "ownProfileId = (await seedFamily(db(), [])).owner.profileId; });"],
  ["await expect(page.getByTestId('upload-open'), 'the app stays usable').toBeEnabled();", "await expect(page.getByTestId('add-report'), 'the app stays usable').toBeEnabled();"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
