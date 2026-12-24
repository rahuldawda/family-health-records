#!/usr/bin/env node
// Amendment to ONE PROTECTED subflow (qa, 24 Dec 2026, fast path, wait and scroll only): e2e/mobile/subflows/add-person-form.yaml typed the name and tapped add-dob with the keyboard still
// open. At 320x640 the keyboard covers add-dob: nightly job 159048926266 failed STORY-064 here ("Element not found: Id matching regex: add-dob", after "Input text ${NAME}" completed).
// The keyboard is now closed and add-dob scrolled to, as the flows already do before the relationship. STORY-064 and STORY-092 use the subflow. No assertion changes.
//   node docs/testing/s5-protected-amendments/amend-add-person-keyboard.mjs --check
//   node docs/testing/s5-protected-amendments/amend-add-person-keyboard.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'e2e/mobile/subflows/add-person-form.yaml';
const OLD = '- inputText: ${NAME}\n- tapOn:\n    id: add-dob\n';
const NEW = '- inputText: ${NAME}\n- hideKeyboard\n- scrollUntilVisible:\n    element:\n      id: add-dob\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: add-dob\n';
const text = readFileSync(resolve(root, F), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${F}: expected the old text exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${F}\n`);
