#!/usr/bin/env node
// Expected-value amendment to ONE PROTECTED test (qa-lead, 21 Dec 2026), #86: the Android crash hook of the error boundary e2e is the deep link fhr-e2e://crash (docs/testing/s5/S5-0b.md, "Mobile crash proof"). The E2E
// build's intent filters declared only the host `identity`, so the link never reached the app. The expected list of the E2E intent filters gains { scheme fhr-e2e, host crash }, exactly, and the title says so.
// Nothing else is allowed: no other host, no other scheme, and the plugin stays applied only when the E2E flag is set (the next test, unchanged). The artefact guard already lists fhr-e2e://crash.
// #74 declares its `engines-selftest` host in a separate plugin (with-engines-selftest-link.ts) and leaves this test as it is, so the two changes do not touch the same lines.
//
//   node docs/testing/s5-protected-amendments/amend-085-e2e-crash-host.mjs --check
//   node docs/testing/s5-protected-amendments/amend-085-e2e-crash-host.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-085.e2e-network.test.ts';
const edits = [
  ["the E2E intent filters cover the invite preview origin and the identity link only'", "the E2E intent filters cover the invite preview origin, the identity link and the crash link only'"],
  ["      { 'android:scheme': 'fhr-e2e', 'android:host': 'identity' },\n    ]);", "      { 'android:scheme': 'fhr-e2e', 'android:host': 'identity' },\n      { 'android:scheme': 'fhr-e2e', 'android:host': 'crash' },\n    ]);"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
