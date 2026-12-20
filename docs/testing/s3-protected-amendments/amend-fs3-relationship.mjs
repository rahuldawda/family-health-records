#!/usr/bin/env node
// Edits to the PROTECTED screen tests apps/web/test/STORY-064.profile-form.test.tsx and apps/mobile/test/STORY-064.profile-form.test.tsx, prepared by the
// qa-lead on 20 Dec 2026 after the react-developer found a contradiction: the designer's confirmed rule (int/s3 85777a9) is that FS-3 "Continue" stays
// disabled with the reason "Choose a relationship" (key family.add.reason.relationship) until a relationship is chosen, and the server refuses a missing one.
// The old "both given" case gave a name and a date only. This script (1) passes relationship="parent" in that case and (2) adds the case "name and date, no
// relationship: disabled, reason Choose a relationship". Each old text must occur exactly once per file, or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-fs3-relationship.mjs --check
//   node docs/testing/s3-protected-amendments/amend-fs3-relationship.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const files = ['apps/web/test/STORY-064.profile-form.test.tsx', 'apps/mobile/test/STORY-064.profile-form.test.tsx'];
const OLD = "  it('STORY-064 AC9 both given: Continue is enabled, no reason; the button says \"Continue\", not \"Save\" (nothing is saved on this screen)', () => {\n    const html = addP({ initialName: 'Gita Grandma', initialDate: filled });\n";
const NEW = "  it('STORY-064 AC9 name and date but no relationship: Continue is disabled with the reason \"Choose a relationship\" (the server refuses a missing relationship)', () => {\n    const html = addP({ initialName: 'Gita Grandma', initialDate: filled });\n    expect(isDisabled(byId(html, 'add-continue'))).toBe(true);\n    expect(text(byId(html, 'add-reason'))).toBe('Choose a relationship');\n  });\n  it('STORY-064 AC9 the reasons come in the order name, date of birth, relationship; offline comes before all of them', () => {\n    expect(text(byId(addP({ initialDate: filled }), 'add-reason'))).toBe('Add a name first');\n    expect(text(byId(addP({ initialName: 'Gita Grandma', relationship: 'parent' }), 'add-reason'))).toBe('Add a date of birth');\n    expect(text(byId(addP({ initialName: 'Gita Grandma', initialDate: filled, online: false }), 'add-reason'))).toBe('Needs a connection');\n  });\n  it('STORY-064 AC9 all three given: Continue is enabled, no reason; the button says \"Continue\", not \"Save\" (nothing is saved on this screen)', () => {\n    const html = addP({ initialName: 'Gita Grandma', initialDate: filled, relationship: 'parent' });\n";

const results = [];
let failed = false;
for (const file of files) {
  const text = readFileSync(resolve(root, file), 'utf8');
  const n = text.split(OLD).length - 1;
  if (n !== 1) { process.stderr.write(`FAIL ${file}: expected the old text once, found ${n}\n`); failed = true; continue; }
  results.push([file, text.replace(OLD, () => NEW)]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text] of results) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${file}\n`);
  if (!check) writeFileSync(resolve(root, file), text);
}
process.stdout.write(check ? 'Found once in each file. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
