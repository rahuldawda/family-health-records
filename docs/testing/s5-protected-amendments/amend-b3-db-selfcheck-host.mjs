#!/usr/bin/env node
// OPTIONAL amendment to ONE PROTECTED test (qa-lead, 21 Dec 2026), #92: the E2E database self-check is the deep link fhr-e2e://db-selfcheck. If the build declares its intent-filter host in with-e2e-network.ts, the expected
// list of the E2E intent filters in STORY-085.e2e-network.test.ts gains { scheme fhr-e2e, host db-selfcheck }, exactly, and the title says so. A build that declares the host in a plugin of its own (as the engines self-test
// does) does not need this script. No other host is allowed.
//
//   node docs/testing/s5-protected-amendments/amend-b3-db-selfcheck-host.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-db-selfcheck-host.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-085.e2e-network.test.ts';
const edits = [
  ["the identity link and the crash link only'", "the identity link, the crash link and the database self-check link only'"],
  ["      { 'android:scheme': 'fhr-e2e', 'android:host': 'crash' },\n    ]);", "      { 'android:scheme': 'fhr-e2e', 'android:host': 'crash' },\n      { 'android:scheme': 'fhr-e2e', 'android:host': 'db-selfcheck' },\n    ]);"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
