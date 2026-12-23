#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 22 Dec 2026), S5-A7, for qa-lead approval: e2e/mobile/STORY-001-upload-photos.yaml asserts `upload-page-3` is visible right after "Your pages" opens.
// Run on 12df04a (job 157385540882): the three photos WERE selected (the screen dump holds upload-page-1, upload-page-2 and upload-page-3, so the document has three pages), but page 3 is in the
// hierarchy without its "Page 3" label: it sits at the bottom edge of the 320x640 screen, below the fold, and Maestro does not count a clipped element as visible (the assertion waited 17 s and failed).
// The step now scrolls until `upload-page-3` is visible (it returns at once when it already is), and the same before the later tap on it. Everything the flow asserts stays: pages 1 to 3 visible, no page 4.
//
//   node docs/testing/s5-protected-amendments/amend-a7-photos-scroll-page3.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-photos-scroll-page3.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-001-upload-photos.yaml';
const scroll = '- scrollUntilVisible:\n    element:\n      id: upload-page-3\n    direction: DOWN\n    timeout: 15000\n';
const edits = [
  ['- assertVisible:\n    id: upload-page-3\n- assertNotVisible:\n    id: upload-page-4\n', `# page 3 can be below the fold of a small screen: scroll to it first\n${scroll}- assertVisible:\n    id: upload-page-3\n- assertNotVisible:\n    id: upload-page-4\n`],
  ['- tapOn:\n    id: upload-page-3\n', `${scroll}- tapOn:\n    id: upload-page-3\n`],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.map(([old]) => [old, text.split(old).length - 1]).filter(([, n]) => n !== 1).map(([old, n]) => `${file}: expected the old text exactly once, found ${n}: ${old.split('\n')[0]}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
