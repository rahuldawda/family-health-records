#!/usr/bin/env node
// Amendment to THREE PROTECTED Maestro flows (team lead, 23 Dec 2026), S5-A8, fast path: only how the flow scrolls to a control changes. No assertion, value or driver check is changed or removed.
// Job 158314513194, STORY-011-date-error: `scrollUntilVisible` UP stopped as soon as upload-date was on screen, at the very top edge (Maestro tapped at y=16, under the status bar). The taps missed the field, and the
// text was typed into the next one: the screen dump shows upload-date still "31 2 2019" and upload-lab "28 2 2019". The product is not at fault: it kept the date error and kept Save blocked.
// Now: scroll UP to the page title, then DOWN to the control (subflows/scroll-to.yaml), so it stops clear of the status bar. That is the way the same flow reaches the field the first time, which works.
// Every other "direction: UP" in the S5-A8 flows is followed by reading text, by a tap inside a sheet, or by a scroll DOWN, so it is left alone.
//
//   node docs/testing/s5-protected-amendments/amend-a8-scroll-from-title.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-scroll-from-title.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const up = (id) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: UP\n    timeout: 15000\n`;
const files = {
  'e2e/mobile/STORY-011-date-error.yaml': 'upload-date',
  'e2e/mobile/STORY-011-metadata-confirm.yaml': 'upload-date',
  'e2e/mobile/STORY-011-calm.yaml': 'upload-name-keep',
};

const next = new Map();
for (const [file, id] of Object.entries(files)) {
  const text = readFileSync(resolve(root, file), 'utf8');
  const n = text.split(up(id)).length - 1;
  if (n !== 1) {
    process.stderr.write(`${file}: expected the scroll up to ${id} exactly once, found ${n}. Nothing was changed.\n`);
    process.exit(1);
  }
  next.set(file, text.replace(up(id), () => `# from the title down, so the control does not stop under the status bar\n${up('upload-review-title')}- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: ${id}\n`));
}
if (check) {
  process.stdout.write(`ok: every old text found exactly once in ${next.size} files\n`);
  process.exit(0);
}
for (const [file, text] of next) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${[...next.keys()].join(', ')}\n`);
