#!/usr/bin/env node
// Amendment to ONE PROTECTED pgTAP file (feat/auto-accept-floors, docproc, 22 Dec 2026). Owner decision O1 turns the server switch `app.settings.auto_accept_enabled` on in migration
// 20261222080000. The S5-A10 hardening test asserts the switch is off "by default" and then checks that every role is refused an auto_accepted insert while it is off. After the
// migration the stored default state is on, so the test's starting state must be set by the test: this adds a check that the stored switch is on (plan 192 to 193) and one statement, `update app.settings set auto_accept_enabled = false;`, in front
// of the first off-state assertion (the service role does it, as in the test's own later `update ... = true`), and renames that assertion so it no longer claims a default. Nothing else changes:
// every refusal is still tested with the switch off, and the same file still tests it on. Apply in the same commit as the migration.
//
//   node docs/testing/s5-protected-amendments/amend-o1-auto-accept-switch-on.mjs --check
//   node docs/testing/s5-protected-amendments/amend-o1-auto-accept-switch-on.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-059_edit_hardening.test.sql';
const OLD = "select is(pg_temp.svc('select auto_accept_enabled::text from app.settings'), 'false', 'STORY-059 P-M1: the switch is off by default');";
const TRUE_CHECK = "select is(pg_temp.svc('select auto_accept_enabled::text from app.settings'), 'true', 'STORY-059 P-M1: after migration 20261222080000 the stored switch is on (O1)');\n";
const NEW = TRUE_CHECK + "update app.settings set auto_accept_enabled = false; -- after migration 20261222080000 (owner decision O1) the stored state is on; this block tests the off state, so it starts there\n"
  + "select is(pg_temp.svc('select auto_accept_enabled::text from app.settings'), 'false', 'STORY-059 P-M1: the switch reads off once the service role has turned it off');";

const PLAN_OLD = 'select plan(192);';
const PLAN_NEW = 'select plan(193);';
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
const np = text.split(PLAN_OLD).length - 1;
if (n !== 1 || np !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times and the plan line ${np} times, not once each.\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text and the plan line are each found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW).replace(PLAN_OLD, () => PLAN_NEW));
process.stdout.write(`amended ${file}\n`);
