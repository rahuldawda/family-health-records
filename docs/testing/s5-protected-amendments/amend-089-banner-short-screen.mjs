#!/usr/bin/env node
// Amendment to a qa-lead acceptance flow (e2e/mobile/STORY-089-update-available.yaml, STORY-089 AC3), proposed by the Android developer, 23 Dec 2026. Needs the qa-lead's yes.
// On a short screen (320x640 dp at 200% font) Home draws the banner after the emergency card, so that the Home title and the card are not pushed off the first screen
// (apps/mobile/src/update/UpdateSlot.tsx). The banner is then below the fold: the flow scrolls DOWN to it instead of waiting for it in view and scrolling UP.
// Scroll steps only: what is asserted does not change.
//
//   node docs/testing/s5-protected-amendments/amend-089-banner-short-screen.mjs --check
//   node docs/testing/s5-protected-amendments/amend-089-banner-short-screen.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-089-update-available.yaml';

const wait = `- extendedWaitUntil:
    visible:
      id: "update-banner"
    timeout: 30000
`;
const scroll = (id, direction, timeout) => `- scrollUntilVisible:
    element:
      id: ${id}
    direction: ${direction}
    timeout: ${timeout}
`;
const edits = [
  [wait + scroll('update-banner-text', 'UP', 20000), scroll('update-banner-text', 'DOWN', 30000)],
  [wait + scroll('update-dismiss', 'DOWN', 20000), scroll('update-dismiss', 'DOWN', 30000)],
];

let text = readFileSync(resolve(root, file), 'utf8');
if (edits.some(([old]) => text.split(old).length - 1 !== 1)) { process.stderr.write(`${file}: an old text is not found exactly once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [old, next] of edits) text = text.replace(old, () => next);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
