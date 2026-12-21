#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-080 AC3/AC4, part A), team lead fast path: selector and scroll only (21 Dec 2026). The contact name is on the card
// (its own Text, test id `ec-contact-name`) but below the fold, and assertVisible does not scroll. The flow now scrolls to that element and then asserts the
// same name on it. The sign-out assertion (the name gone after the wipe) is unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-080-scroll-contact.mjs --check
//   node docs/testing/s5-protected-amendments/amend-080-scroll-contact.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-080-signout-wipe-a.yaml';
const old = '    timeout: 15000\n- assertVisible: ${NAME_A}\n- back\n';
const neu = '    timeout: 15000\n'
  + '# the name sits at the bottom of the card, below the fold: scroll to it, then check it is the seeded contact\n'
  + '- scrollUntilVisible:\n    element:\n      id: ec-contact-name\n    direction: DOWN\n    timeout: 15000\n'
  + '- assertVisible:\n    id: ec-contact-name\n    text: ${NAME_A}\n- back\n';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
