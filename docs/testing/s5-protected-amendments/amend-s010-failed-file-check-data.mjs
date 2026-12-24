#!/usr/bin/env node
// Amendment to ONE PROTECTED spec (react-developer, 24 Dec 2026), for the qa-lead to approve. Test data only; no assertion changes.
// STORY-010 compares the content before saving, so when the same-file check fails the first copy of the same file is still found by its date, lab and values, and that warning is shown in place of
// "We could not check for repeats" (ruling: a found repeat is the better warning). These tests are about a failed file check with nothing else found: the saved report is given another lab name first.
//
//   node docs/testing/s5-protected-amendments/amend-s010-failed-file-check-data.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s010-failed-file-check-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const path = 'e2e/web/STORY-009-duplicate-file.spec.ts';
const helper = "const saveOff = async (page: Page) => expect(id(page, 'upload-save')).toHaveAttribute('aria-disabled', 'true');\n";
const added = "/** STORY-010: so that only the same-file check could find the saved copy (the content check compares date, lab and values) */\n"
  + "const otherContent = () => db().exec(`update public.documents set lab_or_hospital = 'Another Synthetic Lab' where profile_id = '${parent}'`);\n";
// the three tests of the failed check, and the accessibility case "the check failed": each is the only test with this beginning
const saved = "await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent);";
const renamed = `${saved} await otherContent();`;
const titles = [
  "the check fails (500 with a PostgREST body)",
  "offline at UP-7: the failed line and the offline line",
  "the re-check fails again: the failed line",
  "['the check failed', async",
];

let text = readFileSync(resolve(root, path), 'utf8');
if (text.includes(added)) { process.stdout.write(`already applied: ${path}\n`); process.exit(0); }
if (text.split(helper).length !== 2) { process.stderr.write(`cannot apply: the helper line was not found once in ${path}\n`); process.exit(1); }
text = text.replace(helper, helper + added);
for (const title of titles) {
  const at = text.split(title).length === 2 ? text.indexOf(title) : -1;
  const from = at < 0 ? -1 : text.indexOf(saved, at);
  // the data line stands in that test's first lines
  if (from < 0 || from - at > 400) { process.stderr.write(`cannot apply: not found in ${path}: ${title}\n`); process.exit(1); }
  text = text.slice(0, from) + renamed + text.slice(from + saved.length);
}
if (!check) writeFileSync(resolve(root, path), text);
process.stdout.write(`${check ? 'would amend' : 'amended'}: ${path}\n`);
