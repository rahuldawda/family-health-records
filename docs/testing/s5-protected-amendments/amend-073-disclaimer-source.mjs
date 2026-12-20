#!/usr/bin/env node
// Amendment to three PROTECTED STORY-073 tests (qa-lead, 20 Dec 2026), no assertion weakened: each pinned the disclaimer footer to a literal ("Not a medical device; consult a doctor."), which the compliance wording
// (docs/compliance/DISCLAIMER.md, PR #69) replaces. They now read the text from the catalogue key `disclaimer.footer`, so the new wording needs no test change, and the footer must still say exactly what the
// catalogue says. The web and mobile unit tests ask the app's own i18n for the key; the e2e spec reads the bundled English file (disclaimer.json, or common.json while the key still lives there).
//
//   node docs/testing/s5-protected-amendments/amend-073-disclaimer-source.mjs --check
//   node docs/testing/s5-protected-amendments/amend-073-disclaimer-source.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const LITERAL = "'Not a medical device; consult a doctor.'";
const UNIT_NEW = "createI18n({ locale: 'en-IN' }).t('disclaimer.footer')";
const E2E_HELPER = [
  "import { expect, test, type Page } from '@playwright/test';",
  "import { readFileSync } from 'node:fs';",
  "import { resolve } from 'node:path';",
  '',
  '// the disclaimer wording comes from the catalogue, not from this file: disclaimer.json, or common.json while the key still lives there',
  'const DISCLAIMER_FOOTER: string = (() => {',
  "  for (const f of ['disclaimer', 'common']) {",
  "    const j = JSON.parse(readFileSync(resolve(import.meta.dirname, `../../packages/i18n/locales/en/${f}.json`), 'utf8')) as { disclaimer?: { footer?: string } };",
  '    if (j.disclaimer?.footer) return j.disclaimer.footer;',
  '  }',
  "  throw new Error('disclaimer.footer is not in the English catalogue');",
  '})();',
].join('\n');

const jobs = [
  { file: 'apps/web/test/STORY-073.calm-shell.test.tsx', edits: [[`.toBe(${LITERAL})`, `.toBe(${UNIT_NEW})`]] },
  { file: 'apps/mobile/test/STORY-073.calm-shell.test.tsx', edits: [[`.toBe(${LITERAL})`, `.toBe(${UNIT_NEW})`]] },
  { file: 'e2e/web/STORY-073-calm-shell.spec.ts', edits: [
    ["import { expect, test, type Page } from '@playwright/test';", E2E_HELPER],
    [`.toHaveText(${LITERAL})`, '.toHaveText(DISCLAIMER_FOOTER)'],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 60)}`); }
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
