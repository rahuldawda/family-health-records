#!/usr/bin/env node
// Harness amendment for S5-B5 (STORY-090), qa-lead, 22 Dec 2026, for the team lead to apply on the fast path (harness and test data only).
// Why: the Maestro seeds of the emergency-card flows (STORY-051, STORY-080: seed-emergency-offline, -alone, -standard, -calm, -two-accounts, run by `seed_b` in scripts/ci/run-maestro.sh) live in
// e2e/support/seed-s5b.ts and call `resetSql()` WITHOUT E2E_ACK_DISCLAIMER. Since amend-090-harness-trigger-scope.mjs, `resetSql` installs the acknowledgement trigger only when that variable is "1" and DROPS it
// otherwise, so every such seed removed the trigger, and the accounts it then made met "Please read" (`id: home-title is visible` failed in STORY-080-signout-wipe-b and the other emergency flows).
// Fix: seed-s5b.ts sets the variable like maestro-seed.ts and seed-slice3.ts do. All the places that call `resetSql` were checked: maestro-seed.ts, seed-slice3.ts (and seed-disclaimer.ts and seed-person-choice.ts,
// which go through it) and apps/web/playwright.config.ts already set it; e2e/support/flow.ts runs inside the browser specs, whose config sets it. No STORY-090 flow uses seed-s5b.ts, so none loses the step.
//
//   node docs/testing/s5-protected-amendments/amend-090-seed-s5b-ack-env.mjs --check
//   node docs/testing/s5-protected-amendments/amend-090-seed-s5b-ack-env.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/support/seed-s5b.ts';

const OLD = "import { IDS, FAMILY, TEXT_VERSIONS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';\n";
const NEW = `${OLD}process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts); the functions int tests do not set this\n`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
