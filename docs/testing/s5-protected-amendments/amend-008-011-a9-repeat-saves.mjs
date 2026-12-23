#!/usr/bin/env node
// Amendment to two PROTECTED web specs (e2e/web/STORY-008-document-type.spec.ts, e2e/web/STORY-011-metadata-confirm.spec.ts), qa-lead, 22 Dec 2026, for the team lead to apply with the S5-A9 merge (PR #121).
// Why: from S5-A9 on, adding a file that is already saved for anyone in the family shows the repeat warning and Save report stays aria-disabled until Skip or Save anyway. Two older specs save the same fixture
// bytes more than once (008 AC-3 "every one of the nine types", which adds fx22 nine times, and the 011 Calm AC-5 case). The product is right; the tests' intent is "each type can be chosen and saved".
// Fix (test data only): after each save the saved row's hashes are made unique by the service role (a row is still there, with its type, so the final row check is unchanged), so the next add of the same
// file is a first add. "Save anyway" is not used (that is S5-A9's own test). In the Calm case the same call runs before the add, so a row left by an earlier test cannot match.
//
//   node docs/testing/s5-protected-amendments/amend-008-011-a9-repeat-saves.mjs --check
//   node docs/testing/s5-protected-amendments/amend-008-011-a9-repeat-saves.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const UNMATCH = "const unmatch = () => db().exec(`update public.documents set sha256 = encode(sha256((id::text || 'a')::bytea), 'hex'), source_sha256 = encode(sha256((id::text || 'b')::bytea), 'hex')`); // S5-A9: a saved copy must not make the next add of the same file a repeat\n";
const plan = [
  {
    file: 'e2e/web/STORY-008-document-type.spec.ts',
    edits: [
      { old: "import { requireEnv } from './support/app.ts';\n", new: "import { db, requireEnv } from './support/app.ts';\n" },
      { old: "test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });\n", new: "test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });\n" + UNMATCH },
      { old: "      await save(page); await page.getByTestId('upload-done').click();\n    }\n    await expect.poll(async () => (await rows()).map((r) => r.type)).toEqual(TYPE_KEYS);", new: "      await save(page); await page.getByTestId('upload-done').click(); await unmatch();\n    }\n    await expect.poll(async () => (await rows()).map((r) => r.type)).toEqual(TYPE_KEYS);" },
    ],
  },
  {
    file: 'e2e/web/STORY-011-metadata-confirm.spec.ts',
    edits: [
      { old: "const reasonOf = (page: Page) => page.getByTestId('upload-save-reason');\n", new: "const reasonOf = (page: Page) => page.getByTestId('upload-save-reason');\n" + UNMATCH },
      { old: "    const w = await seedWorld({ calm: true }); const e = expectedOf('fx01').document;\n    await reviewOf(page, fx01(), w.patientA);\n    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient A' }));\n    await expect(page.getByTestId('upload-person-change')).toBeVisible();\n    await expect(page.getByTestId('upload-date-line')).toContainText(word('upload.date.calmLine', { date: '' }).replace(/\\s+$/, ''));\n    await expect(page.getByTestId('upload-date-line')).toContainText(boxesOf(e.date).year);\n    await expect(page.getByTestId('upload-date-suggested'))", new: "    const w = await seedWorld({ calm: true }); const e = expectedOf('fx01').document; await unmatch();\n    await reviewOf(page, fx01(), w.patientA);\n    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient A' }));\n    await expect(page.getByTestId('upload-person-change')).toBeVisible();\n    await expect(page.getByTestId('upload-date-line')).toContainText(word('upload.date.calmLine', { date: '' }).replace(/\\s+$/, ''));\n    await expect(page.getByTestId('upload-date-line')).toContainText(boxesOf(e.date).year);\n    await expect(page.getByTestId('upload-date-suggested'))" },
    ],
  },
];

let bad = 0; const texts = new Map();
for (const { file, edits } of plan) {
  const text = readFileSync(resolve(root, file), 'utf8'); texts.set(file, text);
  for (const e of edits) if (text.split(e.old).length - 1 !== 1) { process.stderr.write(`${file}: "${e.old.slice(0, 70)}" is not found exactly once.\n`); bad++; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const { file, edits } of plan) { let t = texts.get(file); for (const e of edits) t = t.replace(e.old, () => e.new); writeFileSync(resolve(root, file), t); process.stdout.write(`changed ${file}\n`); }
