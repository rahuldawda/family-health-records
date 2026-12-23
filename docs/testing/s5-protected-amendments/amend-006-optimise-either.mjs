#!/usr/bin/env node
// Amendment to two PROTECTED flows (e2e/mobile/STORY-006-optimise.yaml, STORY-006 AC4, and e2e/mobile/STORY-007-page-removal.yaml, STORY-007 AC7), android-qa, 21 Dec 2026, qa-lead approved with conditions.
// Why: CI run 50888034526 (300e877): on the emulator the review of the fx21 scan says "It will be saved as it was. We could not make this file smaller." (id upload-not-optimised) instead of "Made smaller: ...".
// 1. STORY-006-optimise: ONLY the fx21 expectation changes. The sizes line is still asserted when the line is shown (text ${SIZES}); when it is not shown, the flow accepts upload-not-optimised and nothing else, so a screen with
//    neither still fails. Everything else in the flow is unchanged.
// 2. STORY-007-page-removal (the qa-lead's condition): it already uses a fixture with removable pages (fx18-cover-summary-blank-removed-digital: pages 1, 3 and 4 removed) and asserts upload-removed-pages and
//    upload-kept-pages, but it did NOT assert upload-made-smaller. With real removal the file shrinks, so the review must say so: one line is added, assertVisible upload-made-smaller, right after the kept-pages line,
//    before the absences. The removal itself needs the removal thresholds in the E2E build (react).
//
//   node docs/testing/s5-protected-amendments/amend-006-optimise-either.mjs --check
//   node docs/testing/s5-protected-amendments/amend-006-optimise-either.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const edits = [
  {
    file: 'e2e/mobile/STORY-006-optimise.yaml',
    old: '- assertVisible:\n    id: upload-made-smaller\n    text: ${SIZES}\n- assertNotVisible:\n    id: upload-save-failed\n',
    new: `# the review of the fx21 scan says either how much smaller it is, or that it is saved as it was (the on-device optimise step may not make this file smaller): exactly one of the two
- runFlow:
    when:
      visible:
        id: upload-made-smaller
    commands:
      - assertVisible:
          id: upload-made-smaller
          text: \${SIZES}
- runFlow:
    when:
      notVisible:
        id: upload-made-smaller
    commands:
      - assertVisible:
          id: upload-not-optimised
- assertNotVisible:
    id: upload-save-failed
`,
  },
  {
    file: 'e2e/mobile/STORY-007-page-removal.yaml',
    old: '- assertVisible:\n    id: upload-kept-pages\n    text: "${KEPT} page kept\\\\."\n',
    new: '- assertVisible:\n    id: upload-kept-pages\n    text: "${KEPT} page kept\\\\."\n# removing pages makes the file smaller: the review says so (the qa-lead\'s condition for the sizes expectation of STORY-006)\n- assertVisible:\n    id: upload-made-smaller\n',
  },
];

const byFile = new Map();
for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
let failed = false;
const out = new Map();
for (const [file, list] of byFile) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of list) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: an old text occurs ${n} times, not once\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  out.set(file, text);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
