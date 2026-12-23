#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 23 Dec 2026), S5-A8, fast path (scroll only; the qa-lead to note): e2e/mobile/STORY-008-document-type.yaml asserts all nine rows of the document-type sheet visible
// without scrolling. Job 158044857707 (5f0f3ab, the first run of the A8 driver): "Assertion is false: id: upload-type-option-insurance_policy is visible" (1 m 6 s); the screen dump holds the sheet with rows
// lab_report to bill and not the last two. Nine 56 dp rows, the title and Close do not fit the 90 % maximum height of the sheet on the 320x640 CI screen; the sheet is a ScrollView (apps/mobile/src/kit.tsx, Sheet), so
// the last two rows are reachable by scrolling, which is how a person reaches them. The app is right. The flow scrolls to insurance_policy and then other before asserting them, and back up to the bill row before it taps it
// (it is above the fold once the sheet is scrolled to the end). Every assertion and the tap stay.
//
//   node docs/testing/s5-protected-amendments/amend-a8-type-sheet-scroll.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-type-sheet-scroll.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/mobile/STORY-008-document-type.yaml';
const sc = (id, dir) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: ${dir}\n    timeout: 15000\n`;
const edits = [
  ['- assertVisible:\n    id: upload-type-option-insurance_policy\n', `# nine rows do not fit the sheet on a small screen: scroll to the last rows first\n${sc('upload-type-option-insurance_policy', 'DOWN')}- assertVisible:\n    id: upload-type-option-insurance_policy\n`],
  ['- assertVisible:\n    id: upload-type-option-other\n- tapOn:\n    id: upload-type-option-bill\n', `${sc('upload-type-option-other', 'DOWN')}- assertVisible:\n    id: upload-type-option-other\n${sc('upload-type-option-bill', 'UP')}- tapOn:\n    id: upload-type-option-bill\n`],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.map(([old]) => [old, text.split(old).length - 1]).filter(([, n]) => n !== 1).map(([old, n]) => `${file}: expected the old text exactly once, found ${n}: ${old.split('\n')[1]}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
