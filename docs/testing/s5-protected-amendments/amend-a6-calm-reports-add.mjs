#!/usr/bin/env node
// Amendment to ONE PROTECTED web e2e spec (qa-lead, 21 Dec 2026), #93 (S5-A6): e2e/web/STORY-073-calm-shell.spec.ts line 67 asked that the Calm Reports tab show no "Add a report". The signed-off S5-A6 design
// (docs/design/reviews/s5-a6-web-upload.md, entry points and "Viewer and other roles") puts "Add a report" on Home and on Reports in both looks, Calm included, for everyone who may add (owner, caregiver, member), and
// for a viewer nothing at all, with Reports saying "Ask your family to add one". So for an editor in Calm the Reports tab has exactly one "Add a report" (one `add-report`, and one text); for a viewer none, and the
// "Ask your family to add one" line shows. The h1, aria-current and empty-text checks stay as they are.
//
//   node docs/testing/s5-protected-amendments/amend-a6-calm-reports-add.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a6-calm-reports-add.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-073-calm-shell.spec.ts';
const edits = [
  ["    await expect(page.getByText(/add a report/i)).toHaveCount(0);\n",
   "    await expect(page.getByTestId('add-report')).toHaveCount(1); // S5-A6: an editor sees \"Add a report\" on Reports in Calm too, exactly once\n    await expect(page.getByText(/add a report/i)).toHaveCount(1);\n"],
  ["    await expect(page.getByText('Ask your family to add one')).toBeVisible();\n  });\n",
   "    await expect(page.getByText('Ask your family to add one')).toBeVisible();\n    await expect(page.getByTestId('add-report')).toHaveCount(0); // a viewer has no way in: not rendered, not greyed\n    await expect(page.getByText(/add a report/i)).toHaveCount(0);\n  });\n"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
