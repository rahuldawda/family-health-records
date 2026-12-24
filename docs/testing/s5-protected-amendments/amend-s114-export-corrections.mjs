#!/usr/bin/env node
// Amendment to the STORY-087 browser spec (qa-lead, 23 Dec 2026). STORY-087 AC10 and docs/design/contracts/CORRECTIONS.md (rule 7): both downloads hold corrections.json, the only place in v1
// where the old value and the reason of a correction are seen. The two manifest lists gain the file, and each case now seeds two corrections and checks exactly what the file may hold:
// every key, newest first, no id of any kind, and in "Download my data" only the corrections of the person's own values.
//
//   node docs/testing/s5-protected-amendments/amend-s114-export-corrections.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s114-export-corrections.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'e2e/web/STORY-087-owner-export.spec.ts';
const path = resolve(import.meta.dirname, '../../..', file);

const HELPERS = `/** Two corrections, written as the database keeps them: an older one on the owner's LDL value and a newer one on the caregiver's own profile. Synthetic. */
async function seedCorrections(w: ExportWorld): Promise<void> {
  const row = (profile: string, doc: string, code: string, reason: string | null, at: string) => \`('\${profile}', '\${doc}', 'correct_reading',
    '{"marker_code":"LDL_C","value_original":"182","unit_original":"mg/dL","flag":"H","verification_status":"pending"}',
    '{"marker_code":"LDL_C","value_original":"128","unit_original":"mg/dL","flag":null,"verification_status":"confirmed","doc_type":"lab_report","doc_date":"2026-03-14"}',
    '\${w.fam.owner.userId}', '\${code}', \${reason === null ? 'null' : \`'\${reason}'\`}, '\${at}')\`;
  await db().exec(\`insert into public.change_history (profile_id, document_id, action, before, after, actor_account_id, reason_code, reason, at) values
    \${row(w.own.profileId, w.own.id, 'typed_wrong', null, '2026-12-20T06:00:00Z')},
    \${row(w.sita.profileId, w.sita.id, 'other', 'The lab reprinted it', '2026-12-21T06:00:00Z')}\`);
}
/** One entry of corrections.json: these keys and no others. */
const entry = (date: string, person: string, reason: string) => ({
  date, at: expect.any(String), person, changed_by: WHO.owner.name, change: 'Value corrected', report: { type: 'lab_report', date: '2026-03-14' },
  before: { test: 'LDL cholesterol', value: '182', unit: 'mg/dL', marked: 'High' }, after: { test: 'LDL cholesterol', value: '128', unit: 'mg/dL', marked: null }, reason,
});

test.describe('STORY-087 the owner export (AC4, AC7, SR-17)', () => {`;

const pairs = [
  [`test.describe('STORY-087 the owner export (AC4, AC7, SR-17)', () => {`, HELPERS],
  // the owner's export
  [`    const w = await seedExportWorld(db());
    await signInAs(page, 'owner');
    await openPrivacy(page);
    await openExport(page, 'family');
    await expect(page.getByTestId('export-last'), 'no export has been made yet')`, `    const w = await seedExportWorld(db());
    await seedCorrections(w);
    await signInAs(page, 'owner');
    await openPrivacy(page);
    await openExport(page, 'family');
    await expect(page.getByTestId('export-last'), 'no export has been made yet')`],
  [`      'README.txt', 'account.json', 'activity.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profiles.json',
      ...w.live.map(docPath),
    ].sort());
`, `      'README.txt', 'account.json', 'activity.json', 'corrections.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profiles.json',
      ...w.live.map(docPath),
    ].sort());
    expect(jsonEntry(zip, 'corrections.json'), 'AC10: every correction of the family, newest first').toEqual([
      entry('2026-12-21', WHO.caregiver.name, 'The lab reprinted it'), entry('2026-12-20', WHO.owner.name, 'It was typed wrong before'),
    ]);
    expect(zip.get('README.txt')!.toString('utf8')).toContain('- corrections.json: every correction of a result in the family');
`],
  // "Download my data" of the caregiver
  [`    const sita = must(w.fam, 'caregiver');
    await signInAs(page, 'caregiver');
    await openPrivacy(page);
    await openExport(page, 'mine');
`, `    const sita = must(w.fam, 'caregiver');
    await seedCorrections(w);
    await signInAs(page, 'caregiver');
    await openPrivacy(page);
    await openExport(page, 'mine');
`],
  [`      'README.txt', 'account.json', 'activity.json', 'documents-for-others.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profile.json', docPath(w.sita),
    ].sort());
`, `      'README.txt', 'account.json', 'activity.json', 'corrections.json', 'documents-for-others.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profile.json', docPath(w.sita),
    ].sort());
    expect(jsonEntry(zip, 'corrections.json'), 'AC10: only the corrections of her own values').toEqual([entry('2026-12-21', WHO.caregiver.name, 'The lab reprinted it')]);
    expect(zip.get('README.txt')!.toString('utf8')).toContain('- corrections.json: every correction of your results');
`],
];

let text = readFileSync(path, 'utf8');
for (const [old, neu] of pairs) {
  const found = text.split(old).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected once, found ${found}: ${old.slice(0, 80)}\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => neu);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, text);
process.stdout.write(`amended ${file}\n`);
