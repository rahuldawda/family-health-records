#!/usr/bin/env node
// Amendment to ONE PROTECTED Playwright spec (qa-lead, 22 Dec 2026), an expected-value change from the S5-B7 contract (docs/design/contracts/S5-B7.md section 1) and STORY-026:
// the Calm shell spec (STORY-073, line 74) expects "No results yet" on an empty Calm Trends tab. Trends is now built: for a person with no reports its empty state is `trends-empty`, "No reports yet"
// (NAVIGATION 11.4 order: no reports, reports with nothing read, values waiting). The h1 assertion on the line above stays. Checked in the same spec: Home keeps "No results yet" (the Home empty
// text of STORY-073), Reports keeps "No reports yet" (with "Ask your family to add one" for a Viewer only): their contracts are unchanged.
//   node docs/testing/s5-protected-amendments/amend-b7-calm-shell-trends-empty.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-calm-shell-trends-empty.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-073-calm-shell.spec.ts';
const OLD = "    await expect(page.getByText('No results yet')).toBeVisible();\n    await expect(page.getByTestId('calm-tab-trends')).toHaveAttribute('aria-current', 'page');\n";
const NEW = "    await expect(page.getByTestId('trends-empty')).toHaveText('No reports yet'); // S5-B7 contract section 1: a person with no reports\n    await expect(page.getByTestId('calm-tab-trends')).toHaveAttribute('aria-current', 'page');\n";
const path = resolve(root, file);
const src = readFileSync(path, 'utf8');
const n = src.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, src.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
