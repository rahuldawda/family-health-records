#!/usr/bin/env node
// Amendment for STORY-087's check of the saved archive (team lead; a changed assertion, so it needs the qa-lead). The Android app now puts the time behind the day in the file's name,
// so that no two exports share a name: family-health-records-mine-<day>-<hhmmss>.zip. The check asks for exactly that; a name without the time no longer passes. Where the file must be, that there
// is only one, and everything about its contents stay as they are. The stand-in file name of the script's own test changes with it.
//
//   node docs/testing/s5-protected-amendments/amend-saved-export-name-time.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-saved-export-name-time.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const EDITS = [
  ['scripts/ci/check-saved-export.sh', 'family-health-records-mine-<day>.zip under', 'family-health-records-mine-<day>-<hhmmss>.zip under'],
  ['scripts/ci/check-saved-export.sh', 'mine-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.zip$', 'mine-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{6}\\.zip$'],
  ['scripts/ci/check-saved-export.test.mjs', 'family-health-records-mine-2026-12-26.zip', 'family-health-records-mine-2026-12-26-154207.zip'],
];

const texts = new Map();
const changed = new Set();
for (const [file, from, to] of EDITS) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  texts.set(file, text);
  if (text.includes(to)) continue;
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found it ${found} times: ${from}\n`); process.exit(1); }
  texts.set(file, text.replace(from, () => to));
  changed.add(file);
}
if (changed.size === 0) { process.stdout.write('already applied\n'); process.exit(0); }
for (const file of changed) {
  if (!check) writeFileSync(resolve(root, file), texts.get(file));
  process.stdout.write(`${check ? 'would change' : 'changed'} ${file}\n`);
}
