#!/usr/bin/env node
// Amendment to ONE PROTECTED driver (react-developer, 24 Dec 2026), for the qa-lead to approve: STORY-087 AC10 on Android. The check of the archive pulled from the device also requires `corrections.json`
// (there and possibly empty, never left out). An added assertion, so not the fast path. Names only are read, never contents.
//
//   node docs/testing/s5-protected-amendments/amend-s087-saved-export-corrections.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s087-saved-export-corrections.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const path = 'scripts/ci/check-saved-export.sh';
const readme = `if ! unzip -Z1 "\${tmp}/export.zip" | grep -qi 'readme'; then echo "::error title=STORY-087 AC3::the archive has no README (\${size} bytes)"; exit 1; fi\n`;
const corrections = `if ! unzip -Z1 "\${tmp}/export.zip" | grep -qx 'corrections.json'; then echo "::error title=STORY-087 AC10::the archive has no corrections.json (\${size} bytes)"; exit 1; fi\n`;

const text = readFileSync(resolve(root, path), 'utf8');
if (text.includes(corrections)) { process.stdout.write(`already applied: ${path}\n`); process.exit(0); }
if (text.split(readme).length !== 2) { process.stderr.write(`cannot apply: the README line was not found once in ${path}\n`); process.exit(1); }
if (!check) writeFileSync(resolve(root, path), text.replace(readme, readme + corrections));
process.stdout.write(`${check ? 'would amend' : 'amended'}: ${path}\n`);
