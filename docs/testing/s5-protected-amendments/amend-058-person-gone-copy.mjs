#!/usr/bin/env node
// Amendment to three PROTECTED STORY-058 tests (S5-B4), qa-lead, 21 Dec 2026. Team lead copy decision (design-manager L4: Home and Trends show results, not reports):
// `person.gone` becomes "This person is not available any more. Showing you." (still nameless). The three tests expect the old ending "Showing your own reports."; this changes that
// expected text in each and nothing else. Apply it in one commit with the string change in packages/i18n/locales/en/person.json. The qa-lead's writing it is the qa-lead's approval.
//
//   node docs/testing/s5-protected-amendments/amend-058-person-gone-copy.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-person-gone-copy.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const PLAIN_OLD = "'This person is not available any more. Showing your own reports.'";
const PLAIN_NEW = "'This person is not available any more. Showing you.'";
const edits = [
  { file: 'apps/web/test/STORY-058.person-sheet.test.tsx', old: PLAIN_OLD, new: PLAIN_NEW },
  { file: 'apps/mobile/test/STORY-058.person-sheet.test.tsx', old: PLAIN_OLD, new: PLAIN_NEW },
  { file: 'e2e/web/STORY-058-whose-reports.spec.ts', old: '/This person is not available any more\\. Showing your own reports\\./', new: '/This person is not available any more\\. Showing you\\./' },
];

const texts = edits.map((e) => readFileSync(resolve(root, e.file), 'utf8'));
let bad = false;
edits.forEach((e, i) => {
  const n = texts[i].split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: the old text occurs ${n} times, not once.\n`); bad = true; }
});
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once in each of the three files\n'); process.exit(0); }
edits.forEach((e, i) => { writeFileSync(resolve(root, e.file), texts[i].replace(e.old, () => e.new)); process.stdout.write(`amended ${e.file}\n`); });
