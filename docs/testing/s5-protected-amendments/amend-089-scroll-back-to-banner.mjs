#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-089 AC3, AC8), team lead fast path: order of a wait and a scroll only (24 Dec 2026). It corrects amend-089-banner-first.mjs.
// Cause (PR 170, job 159099305408, 320x640 at 200% font, Standard): the flow scrolls down to Home's title and then waits for the banner without scrolling back,
// so the banner, which stands above the title, is off the screen (the screen dump shows it in the tree). The flow now scrolls up to the banner's text, for as long
// as the old wait (30 s), and then asserts the banner. Every assertion stays.
//
//   node docs/testing/s5-protected-amendments/amend-089-scroll-back-to-banner.mjs --check
//   node docs/testing/s5-protected-amendments/amend-089-scroll-back-to-banner.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-089-update-available.yaml';
const old = `- extendedWaitUntil:
    visible:
      id: "update-banner"
    timeout: 30000
- scrollUntilVisible:
    element:
      id: update-banner-text
    direction: UP
    timeout: 20000
`;
const next = `- scrollUntilVisible:
    element:
      id: update-banner-text
    direction: UP
    timeout: 30000
- assertVisible:
    id: "update-banner"
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the wait for the banner after the title is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
