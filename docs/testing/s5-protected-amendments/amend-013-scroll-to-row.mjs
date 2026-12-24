#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-013 AC-8), team lead fast path: wait and scroll only (24 Dec 2026).
// #168, job 159051923856: "Element not found: trends-row-LDL_C" after 17 s on Trends at 320x640. The screen dump right after it has the row at the very bottom, cut off after its
// third line: it is the second row, under the person button, the title, the group button and the search field. The same step passed on main (jobs 159042556179, 159048926381) with
// the same Trends code, so the row stands on the edge of what Maestro counts as visible; what tipped it is not proved. The flow pressed it without scrolling, against the rule in
// CLAUDE.md. It now waits for the list and scrolls the row to the middle before the press. A list that does not come still fails. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-013-scroll-to-row.mjs --check
//   node docs/testing/s5-protected-amendments/amend-013-scroll-to-row.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-013-routing.yaml';
const old = `    file: subflows/open-trends.yaml
- tapOn:
    id: trends-row-LDL_C
`;
const next = `    file: subflows/open-trends.yaml
- extendedWaitUntil:
    visible:
      id: trends-list
    timeout: 20000
- scrollUntilVisible:
    element:
      id: trends-row-LDL_C
    direction: DOWN
    timeout: 20000
    centerElement: true # the second row stands on the bottom edge of a 640 high screen
- tapOn:
    id: trends-row-LDL_C
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the press on the row is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
