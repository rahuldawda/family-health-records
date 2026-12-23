#!/usr/bin/env node
// Amendment to e2e/mobile/subflows/open-review.yaml (protected; androidqa, 23 Dec 2026), fast path: one scroll is added before the tap on "Add a report". No assertion, value or tap target changes.
// Calm Home is not the Standard one: "Add a report" is not pinned, it is the last control of the scrolling page (CalmTab.tsx, AddReportFab.tsx), under the title and the emergency card, above the tab bar,
// on 320x640. STORY-011-calm is the first flow that opens it in Calm, and it runs after the step that failed CI, so it has never run. Found by reading; whether the button is below the fold was not measured.
// Where the button is already on screen (Standard Home: pinned) the step does nothing.
//
//   node docs/testing/s5-protected-amendments/amend-a8-add-report-scroll.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-add-report-scroll.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const file = 'e2e/mobile/subflows/open-review.yaml';
const old = '- tapOn:\n    id: add-report\n';
const added = '- scrollUntilVisible:\n    element:\n      id: add-report\n    direction: DOWN\n    timeout: 20000\n';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1 || text.includes(added)) { process.stderr.write(`${file}: expected the tap on add-report once, not yet amended (found ${n})\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => added + old));
process.stdout.write(`amended ${file}\n`);
