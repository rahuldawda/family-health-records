#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 23 Dec 2026), S5-B9, fast path (scroll only; the qa-lead to note): e2e/mobile/STORY-025-timeline.yaml scrolls UP until `reports-go-year` is visible and then taps it.
// Job 158200652312 (8ccd702): `Tap on id: reports-go-year` COMPLETED, then `reports-years-sheet is visible` FAILED. The tap log says why: the button's bounds were [16,0][304,35], a 56 dp button clipped by the top
// edge of the screen (the dump after the failure shows the list with `reports-go-year` first, and no title and no person button above it), and the tap was aimed at (160, 17), inside the status bar inset, where
// the app gets no touch; the sheet never opened. Maestro counts a clipped element as visible once the clipped part is on the screen, so the scroll stops with the button half under the status bar. The app and the
// sheet are fine. The flow now scrolls UP to the title of the screen (`reports-title`) before it asserts the count line and taps the button, so the button is fully on screen. Every assertion and the tap stay.
//
//   node docs/testing/s5-protected-amendments/amend-b9-go-year-scroll-to-top.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-go-year-scroll-to-top.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/mobile/STORY-025-timeline.yaml';
const old = '- scrollUntilVisible:\n    element:\n      id: reports-go-year\n    direction: UP\n    timeout: 20000\n';
const neu = old + '# the button can stop half under the status bar, where a tap does not reach the app: go to the top of the screen so it is whole\n- scrollUntilVisible:\n    element:\n      id: reports-title\n    direction: UP\n    timeout: 20000\n';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
