#!/usr/bin/env node
// Amendment to e2e/mobile/subflows/open-review.yaml (protected; androidqa, 23 Dec 2026), fast path: one scroll is added before the tap on the person. No assertion, value or tap target changes.
// PR #121, android job at 657765d3: STORY-011-font-scale passed at font scale 1.3 and failed at 2.0 with "Element not found: ... upload-person-...d3". The footer of "Who is this for?" (upload-continue) was on
// screen, the person was not. The person is the fourth of four rows (owner first, then the three seeded people), below the fold at 320x640 and 200% text. The subflow tapped without scrolling.
// Every flow that picks a person through this subflow (STORY-008, 009, 011) gets the scroll, so the Calm flows, whose rows are larger, are covered too.
//
//   node docs/testing/s5-protected-amendments/amend-a8-person-row-scroll.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-person-row-scroll.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const file = 'e2e/mobile/subflows/open-review.yaml';
const old = '      - tapOn:\n          id: upload-person-${PERSON_ID}\n';
const added = '      - scrollUntilVisible:\n          element:\n            id: upload-person-${PERSON_ID}\n          direction: DOWN\n          timeout: 20000\n';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1 || text.includes(added)) { process.stderr.write(`${file}: expected the tap on the person once, not yet amended (found ${n})\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => added + old));
process.stdout.write(`amended ${file}\n`);
