#!/usr/bin/env node
// Amendment to ONE PROTECTED helper (react-developer, 24 Dec 2026), for the qa-lead to approve: STORY-010 reads `lab_values` before saving (the same-content check), and `watchUpload` counted that GET as a send
// of values. A 'values' send is a write: only POST counts. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-s010-upload-values-writes.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s010-upload-values-writes.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const path = 'e2e/web/support/upload.ts';
const from = "u.includes('/rest/v1/lab_values') ? 'values'";
const to = "u.includes('/rest/v1/lab_values') && m === 'POST' ? 'values'";

const text = readFileSync(resolve(root, path), 'utf8');
if (text.includes(to)) { process.stdout.write(`already applied: ${path}\n`); process.exit(0); }
if (text.split(from).length !== 2) { process.stderr.write(`cannot apply: the values line was not found once in ${path}\n`); process.exit(1); }
if (!check) writeFileSync(resolve(root, path), text.replace(from, to));
process.stdout.write(`${check ? 'would amend' : 'amended'}: ${path}\n`);
