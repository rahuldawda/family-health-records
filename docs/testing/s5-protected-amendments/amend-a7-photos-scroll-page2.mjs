#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 22 Dec 2026), S5-A7, fast path (selector/scroll only; qa-lead to note): e2e/mobile/STORY-001-upload-photos.yaml asserts `upload-page-2` is visible right
// after "Your pages" opens. Run e6f789a (job 157556336901): "Assertion is false: id: upload-page-2 is visible" (39 s); it passed on b0ab5a5. Cause (apps/mobile/src/upload/UploadPages.tsx:43-44, design fix 12):
// the page list is ONE column when the width is under 360 dp or the font scale is 1.5 or more, and the CI emulator is 320 dp wide, so page 2 now sits below page 1 and, with the pinned footer, past the fold,
// where Maestro does not count a clipped element as visible. The app is right. The flow scrolls to page 2 before asserting it (page 3 already has its scroll, amend-a7-photos-scroll-page3). Every assertion stays:
// pages 1 to 3 visible, no page 4, and the later tap on page 3 (which already scrolls to it first). No other A7 flow refers to a page id.
//
//   node docs/testing/s5-protected-amendments/amend-a7-photos-scroll-page2.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-photos-scroll-page2.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/mobile/STORY-001-upload-photos.yaml';
const old = '- assertVisible:\n    id: upload-page-2\n';
const neu = '# one column under 360 dp: page 2 is below page 1, scroll to it first\n- scrollUntilVisible:\n    element:\n      id: upload-page-2\n    direction: DOWN\n    timeout: 15000\n- assertVisible:\n    id: upload-page-2\n';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
