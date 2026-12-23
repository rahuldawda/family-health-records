#!/usr/bin/env node
// Amendment to two PROTECTED web specs (e2e/web/STORY-008-document-type.spec.ts, e2e/web/STORY-011-metadata-confirm.spec.ts), platform QA (web), 22 Dec 2026, for the team lead to apply.
// Why: `upload-save` is a button with aria-disabled="true" while it is blocked (UploadReview.tsx), by design (it stays focusable and announces its reason). Playwright treats an aria-disabled
// button as not enabled, so `locator.click()` waits for it to become enabled, which it never does while the blocker stays: the test hits its 240 s timeout on the very step that is meant to prove
// "a press on a blocked Save saves nothing". Seen on Chromium at ba2ca34 in three places (008 AC-2 "suggester failed", 011 AC-6 "typed 31/02/2019", 011 AC-7 banner). The fix is `{ force: true }`
// on those three presses, which skips only the enabled wait; the assertions after the press (no row saved) are unchanged, so each test still proves that the press does nothing.
//
//   node docs/testing/s5-protected-amendments/amend-008-011-blocked-save-click.mjs --check
//   node docs/testing/s5-protected-amendments/amend-008-011-blocked-save-click.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const plan = [
  {
    file: 'e2e/web/STORY-008-document-type.spec.ts',
    edits: [{ old: "await saveButton(page).click(); expect(await rows(), 'a press on the blocked Save saves nothing')", new: "await saveButton(page).click({ force: true }); expect(await rows(), 'a press on the blocked Save saves nothing')" }],
  },
  {
    file: 'e2e/web/STORY-011-metadata-confirm.spec.ts',
    edits: [
      { old: 'await saveButton(page).click(); // a press on a blocked Save changes nothing and saves nothing', new: 'await saveButton(page).click({ force: true }); // a press on a blocked Save changes nothing and saves nothing' },
      { old: 'await saveButton(page).click(); // a press on a blocked Save saves nothing', new: 'await saveButton(page).click({ force: true }); // a press on a blocked Save saves nothing' },
    ],
  },
];

let bad = 0;
const texts = new Map();
for (const { file, edits } of plan) {
  const text = readFileSync(resolve(root, file), 'utf8');
  texts.set(file, text);
  for (const e of edits) {
    if (text.split(e.old).length - 1 !== 1) { process.stderr.write(`${file}: "${e.old.slice(0, 70)}" is not found exactly once.\n`); bad++; }
  }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const { file, edits } of plan) {
  let out = texts.get(file);
  for (const e of edits) out = out.replace(e.old, () => e.new);
  writeFileSync(resolve(root, file), out);
  process.stdout.write(`amended ${file}\n`);
}
