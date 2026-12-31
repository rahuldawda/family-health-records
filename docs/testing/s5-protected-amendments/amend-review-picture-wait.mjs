#!/usr/bin/env node
// Amendment for STORY-014's web helper (team lead; a wait, fast path). `checkReady` waited 5 s (Playwright's default) for the picture of the row, but the app itself gives one picture up to
// 25 s (DRAW_MS in apps/web/src/review/pictures.ts: sign, fetch, start PDF.js, draw) before it says "We could not show the picture". On a slow runner the marker was still there after 5 s:
// job 163811197041, web-e2e shard 3/14, 1 of 277 tests. The wait is now 20 s: the test as a whole still ends at Playwright's 30 s. Nothing that is checked changes.
//
//   node docs/testing/s5-protected-amendments/amend-review-picture-wait.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-review-picture-wait.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'e2e/web/support/review.ts';
const OLD = "  await expect(T(page, 'review-crop-loading')).toHaveCount(0);\n";
const NEW = "  await expect(T(page, 'review-crop-loading')).toHaveCount(0, { timeout: 20_000 }); // the app gives one picture up to 25 s (DRAW_MS in review/pictures.ts)\n";

const path = resolve(root, FILE);
const text = readFileSync(path, 'utf8');
if (text.includes(NEW)) { process.stdout.write('already applied\n'); process.exit(0); }
const found = text.split(OLD).length - 1;
if (found !== 1) { process.stderr.write(`${FILE}: expected the old text once, found it ${found} times\n`); process.exit(1); }
if (check) process.stdout.write(`would change ${FILE}\n`);
else { writeFileSync(path, text.replace(OLD, () => NEW)); process.stdout.write(`changed ${FILE}\n`); }
