#!/usr/bin/env node
// Amendment to ONE PROTECTED pgTAP file (S5, PR #120, 23 Dec 2026), qa-lead approval needed: what the accepted case sends changes.
// Security review of PR #120, M1: the auto-accept gate of 20261222080000 now downgrades a signed-in client's `auto_accepted` insert with no confidence, or one under 0.99, to `pending`
// (`low_confidence`). The one case that expects a row to STAY auto_accepted sends no confidence; it now sends 0.99, the floor. The expected answer, the other cases and the plan count stay.
// The new refusals (null, under the floor, an embedded_ocr page) are asserted in backend/supabase/tests/STORY-013_auto_accept_floor.test.sql.
//
//   node docs/testing/s5-protected-amendments/amend-a120-confidence-floor.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a120-confidence-floor.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const file = 'backend/supabase/tests/STORY-013_auto_accept_server.test.sql';
const old = `select is(pg_temp.ins('d3', 1, :'ok', :'okv'), 'auto_accepted|-', 'STORY-013 AC6 a digital PDF, text-layer page, marker, value, unit, no inequality, parser: stays auto_accepted');`;
const neu = `select is(pg_temp.ins('d3', 1, :'ok' || ', confidence', :'okv' || ', 0.99'), 'auto_accepted|-', 'STORY-013 AC6 a digital PDF, text-layer page, marker, value, unit, no inequality, confidence at the floor, parser: stays auto_accepted');`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old line is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
