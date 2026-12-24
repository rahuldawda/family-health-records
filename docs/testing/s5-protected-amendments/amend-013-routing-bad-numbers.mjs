#!/usr/bin/env node
// Amendment to a PROTECTED STORY-013 test, qa-lead, 23 Dec 2026. STRENGTHENS IT. The "bad numbers" rows had no `version` (and, since the switch fails closed, no `autoAcceptOn: true`),
// so every one of them was pending for a missing field and the test passed even if a bad number were accepted. They now carry both, so only the number decides. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-013-routing-bad-numbers.mjs --check
//   node docs/testing/s5-protected-amendments/amend-013-routing-bad-numbers.mjs [--root <dir>]
// Passes against today's product; no product change goes with it.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? resolve(argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'packages/core/test/STORY-013.routing.test.ts';
const old = '      const cfg = parseThresholds(raw);\n';
const neu = "      const cfg = parseThresholds(typeof raw === 'object' && raw !== null && 'autoAccept' in raw ? { version: 'x', autoAcceptOn: true, ...raw } : raw);\n";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: 1 old text found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file} (1 edit)\n`);
