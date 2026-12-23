#!/usr/bin/env node
// Change to ONE PROTECTED pgTAP file (S5-A12): a COMMENT ONLY. The A12 migration was renamed from 20261222095000 to 20261222098000 (the first number clashed with another branch's).
// No statement and no assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-a12-migration-rename.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-migration-rename.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-013_auto_accept_floor.test.sql';
const old = "-- only a lab report's values stay accepted (20261222095000)\n";
const neu = "-- only a lab report's values stay accepted (20261222098000)\n";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: 1 old text found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file} (1 edit)\n`);
