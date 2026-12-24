#!/usr/bin/env node
// Proposed test-data fix to ONE PROTECTED web test (STORY-008 AC-3, nine types). No assertion changes. For qa-lead.
// Cause: the test saves fx22 (same date, lab and 13 values) nine times for one person. STORY-010's content check rightly finds a repeat, so Save report waits for "Save anyway".
// The helper that already unmatches the saved copy's file hashes now also gives the saved report its own lab name, so the next save is not a repeat of it.
//
//   node docs/testing/s5-protected-amendments/amend-008-nine-types-content.mjs --check
//   node docs/testing/s5-protected-amendments/amend-008-nine-types-content.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const file = 'e2e/web/STORY-008-document-type.spec.ts';
const old = "source_sha256 = encode(sha256((id::text || 'b')::bytea), 'hex')`);";
const next = "source_sha256 = encode(sha256((id::text || 'b')::bytea), 'hex'), lab_or_hospital = 'Synthetic lab ' || id::text`);";
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the unmatch statement exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the unmatch statement is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
