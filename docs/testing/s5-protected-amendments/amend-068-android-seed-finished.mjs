#!/usr/bin/env node
// Amendment to ONE PROTECTED seed (team lead, 24 Dec 2026). Test data only; no assertion changes.
// The reports of "Leave the family" were inserted without a status, so they were unfinished uploads ('uploading'), which every read of reports leaves out: the page rightly said "no reports" (CI job 159136939078).
//
//   node docs/testing/s5-protected-amendments/amend-068-android-seed-finished.mjs --check
//   node docs/testing/s5-protected-amendments/amend-068-android-seed-finished.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const path = 'e2e/support/seed-unrun-flows.ts';
const edits = [
  ['source_sha256, mime_type, size_bytes) values', 'source_sha256, mime_type, size_bytes, status) values'],
  ["'application/pdf', 100);`", "'application/pdf', 100, 'ready');`"],
];

let text = readFileSync(resolve(root, path), 'utf8');
if (edits.every(([, to]) => text.includes(to))) { process.stdout.write(`already applied: ${path}\n`); process.exit(0); }
for (const [from, to] of edits) {
  if (text.split(from).length !== 2) { process.stderr.write(`cannot apply: not found once in ${path}: ${from}\n`); process.exit(1); }
  text = text.replace(from, to);
}
if (!check) writeFileSync(resolve(root, path), text);
process.stdout.write(`${check ? 'would amend' : 'amended'}: ${path}\n`);
