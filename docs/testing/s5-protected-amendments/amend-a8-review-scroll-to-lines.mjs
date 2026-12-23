#!/usr/bin/env node
// Amendment to FOUR PROTECTED Maestro flows (androidqa, 22 Dec 2026), S5-A8 branch, fast path (scroll only; the qa-lead to note): the Android flows of S5-A7 assert the review lines of "Check before saving"
// (upload-kept-pages, upload-removed-pages, upload-made-smaller, upload-not-optimised, upload-photos-as-is) straight after `upload-save` is visible. Job 157638204640 (PR #100, 5a79256): STORY-001-upload-file
// "Assertion is false: id: upload-kept-pages is visible" (1 m 10 s); it passed on the A7 branch. Cause: S5-A8 added the type question and the suggestions block (date, lab, doctor: UploadReview.tsx, ReviewParts.tsx)
// to the same scrolling area, so on the 320x640 CI screen the review lines are below the fold (Save and Cancel are pinned, which is why `upload-save` is visible first); Maestro does not count a clipped element
// as visible. The app is as designed. Each flow scrolls to the line before it reads it. In STORY-006 the two outcomes are chosen by `when: visible`, which would silently take the wrong branch while the line is
// clipped, so the scroll goes in front of that choice (to upload-kept-pages, the last of the lines, which sits just under the sizes line). Every assertion and expected value stays.
//
//   node docs/testing/s5-protected-amendments/amend-a8-review-scroll-to-lines.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-review-scroll-to-lines.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const scroll = (id) => `# the review lines can be below the fold once the suggestions are on the screen (Save is pinned): scroll to the line first\n- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: DOWN\n    timeout: 15000\n`;
const edits = [
  ['e2e/mobile/STORY-001-upload-file.yaml', '- assertVisible:\n    id: upload-kept-pages\n', (o) => scroll('upload-kept-pages') + o],
  ['e2e/mobile/STORY-006-optimise.yaml', '# the review of the fx21 scan says either how much smaller it is', (o) => scroll('upload-kept-pages') + o],
  ['e2e/mobile/STORY-007-page-removal.yaml', '- assertVisible:\n    id: upload-removed-pages\n    text: "${REMOVED} pages removed', (o) => scroll('upload-kept-pages') + o],
  ['e2e/mobile/STORY-001-upload-photos.yaml', '- assertVisible:\n    id: upload-photos-as-is\n', (o) => scroll('upload-photos-as-is') + o],
];

const texts = new Map(edits.map(([file]) => [file, readFileSync(resolve(root, file), 'utf8')]));
const problems = edits.map(([file, old]) => [file, old, texts.get(file).split(old).length - 1]).filter(([, , n]) => n !== 1).map(([file, old, n]) => `${file}: expected the old text exactly once, found ${n}: ${old.split('\n')[0]}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, old, make] of edits) writeFileSync(resolve(root, file), texts.get(file).replace(old, () => make(old)));
process.stdout.write(`amended ${edits.map(([f]) => f).join(', ')}\n`);
