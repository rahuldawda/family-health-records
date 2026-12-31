#!/usr/bin/env node
// Amendment to ONE PROTECTED test (team lead, 31 Dec 2026; the assertion's value changes, so the qa-lead reviews it): ops/test/STORY-097.deploy-workflow.test.ts.
// The deploy workflow must pin supabase/setup-cli to one exact CLI version. That version moves from 3.7.0 to 3.8.0 together with ci.yml, android-flows.yml and backend/supabase/package.json.
// What is checked stays the same: an exact version, never a range or "latest", and every action pinned to a 40-hex commit.
//   node docs/testing/s5-protected-amendments/amend-097-supabase-cli-3-8-0.mjs --check
//   node docs/testing/s5-protected-amendments/amend-097-supabase-cli-3-8-0.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'ops/test/STORY-097.deploy-workflow.test.ts';
const EDITS = [
  ["supabase/setup-cli to CLI 3.7.0', () => {", "supabase/setup-cli to CLI 3.8.0', () => {"],
  ["?.version)).toBe('3.7.0');", "?.version)).toBe('3.8.0');"],
];
let text = readFileSync(resolve(root, F), 'utf8');
const n = EDITS.map(([old]) => text.split(old).length - 1);
if (n.some((c) => c !== 1)) { process.stderr.write(`${F}: expected each old text exactly once, found ${n.join(' and ')} (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: both old texts are found exactly once\n'); process.exit(0); }
for (const [old, now] of EDITS) text = text.replace(old, () => now);
writeFileSync(resolve(root, F), text);
process.stdout.write(`amended ${F}\n`);
