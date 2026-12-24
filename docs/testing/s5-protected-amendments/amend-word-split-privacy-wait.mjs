#!/usr/bin/env node
// Amendment for STORY-073 (developer; a wait, fast path). STORY-073-word-split measured "Your privacy" before the owner's "Export everything I can see" button was drawn (it needs the role,
// which is read after the title), so it usually passed with nothing to measure and failed when the button happened to be there: 8 of 100 loads at 320 px, Calm, 200% text, on
// lead/polish b55ce49d, where the button did cut "everything". The product is fixed in the same branch; this makes the test always measure the button.
//
//   node docs/testing/s5-protected-amendments/amend-word-split-privacy-wait.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-word-split-privacy-wait.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'e2e/web/STORY-073-word-split.spec.ts';
const OLD = "      await expect(page.locator('h1').first()).toBeVisible();\n      await expect.poll(() => badSplits(page), { message: path }).toEqual([]);\n";
const NEW = "      await expect(page.locator('h1').first()).toBeVisible();\n      // the owner's second button is drawn once the role is read: wait for it, or there is nothing to measure\n      if (path === '/settings/privacy') await expect(page.getByTestId('export-family')).toBeVisible();\n      await expect.poll(() => badSplits(page), { message: path }).toEqual([]);\n";

const path = resolve(root, FILE);
const text = readFileSync(path, 'utf8');
if (text.includes(NEW)) { process.stdout.write('already applied\n'); process.exit(0); }
const found = text.split(OLD).length - 1;
if (found !== 1) { process.stderr.write(`${FILE}: expected the old text once, found it ${found} times\n`); process.exit(1); }
if (check) process.stdout.write(`would change ${FILE}\n`);
else { writeFileSync(path, text.replace(OLD, () => NEW)); process.stdout.write(`changed ${FILE}\n`); }
