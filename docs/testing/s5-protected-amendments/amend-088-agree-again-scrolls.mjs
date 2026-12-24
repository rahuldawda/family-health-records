#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-088 AC12), team lead fast path: scrolls only (24 Dec 2026).
// Cause (PR 170, job 159099305434, 320x640): after "Keep my account" the note "Your account is kept. Please read and agree again to use it." stands above step 1
// of the consent screens, and "Continue" is below the screen (the screen dump ends inside the list of what the app keeps). The page scrolls and nothing is cut off.
// Every button of the consent steps is now scrolled to before it is pressed, as STORY-110-agree-again.yaml does. No assertion is changed or dropped.
//
//   node docs/testing/s5-protected-amendments/amend-088-agree-again-scrolls.mjs --check
//   node docs/testing/s5-protected-amendments/amend-088-agree-again-scrolls.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-088-delete-account.yaml';
const tap = (id) => `- tapOn:\n    id: ${id}\n`;
const scroll = (id) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: DOWN\n    timeout: 20000\n`;
const kept = '- assertVisible: "Your account is kept. Please read and agree again to use it."\n';
const old = `${kept}${tap('consent-next')}${scroll('consent-understood')}${tap('consent-understood')}${tap('consent-agree')}${tap('consent-next')}${tap('consent-acknowledge')}`;
const next = kept + ['consent-next', 'consent-understood', 'consent-agree', 'consent-next', 'consent-acknowledge'].map((id) => scroll(id) + tap(id)).join('');
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the consent steps after "Keep my account" are found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
