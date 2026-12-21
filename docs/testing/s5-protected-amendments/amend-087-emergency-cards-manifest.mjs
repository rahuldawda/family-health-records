#!/usr/bin/env node
// Amendment to ONE PROTECTED e2e spec (qa-lead, 21 Dec 2026), STORY-087 with docs/compliance/EMERGENCY_CONTACT.md section 5 (DPDP: the right to one's own data): the owner's export (AC7) and a
// person's own download (AC1) both hold emergency_cards.json (always present, an empty list when there is no card; the contents and the scoping are tested in core, STORY-050.emergency-export.test.ts).
// The two manifests of the STORY-087 owner-export spec gain the file, and each test checks it is a list. Nothing else changes.
//
//   node docs/testing/s5-protected-amendments/amend-087-emergency-cards-manifest.mjs --check
//   node docs/testing/s5-protected-amendments/amend-087-emergency-cards-manifest.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [{ file: 'e2e/web/STORY-087-owner-export.spec.ts', edits: [
  ["'README.txt', 'account.json', 'activity.json', 'documents.json', 'lab_values.json', 'membership.json', 'missing.json', 'profiles.json',\n",
   "'README.txt', 'account.json', 'activity.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profiles.json',\n"],
  ["    expect(Array.isArray(jsonEntry(zip, 'activity.json'))).toBe(true);\n",
   "    expect(Array.isArray(jsonEntry(zip, 'activity.json'))).toBe(true);\n    expect(Array.isArray(jsonEntry(zip, 'emergency_cards.json')), 'the emergency cards are in the owner export, a list').toBe(true);\n"],
  ["'README.txt', 'account.json', 'activity.json', 'documents-for-others.json', 'documents.json', 'lab_values.json', 'membership.json', 'missing.json', 'profile.json', docPath(w.sita),\n",
   "'README.txt', 'account.json', 'activity.json', 'documents-for-others.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profile.json', docPath(w.sita),\n"],
  ["    expect(jsonEntry(zip, 'membership.json')).toMatchObject({ role: 'caregiver' });\n",
   "    expect(jsonEntry(zip, 'membership.json')).toMatchObject({ role: 'caregiver' });\n    expect(Array.isArray(jsonEntry(zip, 'emergency_cards.json')), 'her own card is in her download, a list (empty when she has none)').toBe(true);\n"],
] }];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
