#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-028, web), fast path: a wait only (2 Jan 2027).
// "AC-6 layout: 360 one column, 768 two columns, 1280 three columns" sets the width of the window and reads the columns at once. Since STORY-133 the page
// learns the width from a media query and is drawn again one frame later, so the read sometimes still meets the columns of the width before:
// "Expected: 2, Received: 1" in 2 of 13 runs on one machine. The test now waits for the columns to answer the new width. Every assertion stays as it was, and is made after the wait.
//
//   node docs/testing/s5-protected-amendments/amend-s133-waits.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s133-waits.mjs
//   --root <folder>: another copy of the repository
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const at = process.argv.indexOf('--root');
const root = at > 0 ? resolve(process.argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-028-health-summary.spec.ts';
let text = readFileSync(resolve(root, file), 'utf8');
for (const [width, columns] of [[360, 1], [768, 2], [1280, 3]]) {
  const size = `  await page.setViewportSize({ width: ${width}, height: 900 });\n`;
  const read = `  expect(new Set(await lefts()).size).toBe(${columns});\n`;
  const n = text.split(size + read).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text for ${width} px exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  const wait = `  await expect.poll(async () => new Set(await lefts()).size, 'the page has answered the new width').toBe(${columns});\n`;
  text = text.replace(size + read, () => size + wait + read);
}
if (check) { process.stdout.write('ok: the three widths are found exactly once each\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
