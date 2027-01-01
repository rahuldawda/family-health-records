#!/usr/bin/env node
// Amendment to ONE PROTECTED test (STORY-087 AC14; fast path, test data only): the download now reads `emergency_cards` as well, so the fake server of the sign-export tests must answer
// that read (an empty list, like the other three). No assertion changes. Without it the fake answers 404, and a card read that fails rightly fails the export.
//   node docs/testing/s5-protected-amendments/amend-s087-sign-client-emergency-cards.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s087-sign-client-emergency-cards.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'packages/core/test/STORY-087.sign-client.test.ts';
const OLD = "|| url.includes('/rest/v1/change_history')) return j([]);";
const NEW = "|| url.includes('/rest/v1/change_history') || url.includes('/rest/v1/emergency_cards')) return j([]);";
const text = readFileSync(resolve(root, F), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${F}: expected the old text exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${F}\n`);
