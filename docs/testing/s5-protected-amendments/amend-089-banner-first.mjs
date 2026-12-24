#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-089 AC3, AC8), team lead fast path: wait and scroll only (24 Dec 2026).
// Cause (#168, job 159051923734, 320x640 at 200% font, Standard): the update banner stands above Home's title. When the banner is drawn before Maestro first
// looks, the title is pushed below the screen, so "home-title is visible" waits 30 s and fails although Home is open with the banner (the screen dump shows both).
// The flow now waits for the title or the banner and then scrolls to the title: Home must still be open, the title must still be there. No assertion is dropped.
//
//   node docs/testing/s5-protected-amendments/amend-089-banner-first.mjs --check
//   node docs/testing/s5-protected-amendments/amend-089-banner-first.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-089-update-available.yaml';
const old = `- tapOn:
    id: signin-google
- extendedWaitUntil:
    visible:
      id: "home-title|calm-tab-home"
    timeout: 30000
`;
const next = `- tapOn:
    id: signin-google
# the banner stands above the title and can push it below a small screen at large text
- extendedWaitUntil:
    visible:
      id: "home-title|calm-tab-home|update-banner"
    timeout: 30000
- scrollUntilVisible:
    element:
      id: "home-title|calm-tab-home"
    direction: DOWN
    timeout: 20000
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the first wait is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
