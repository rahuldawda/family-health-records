#!/usr/bin/env node
// Amendment to PROTECTED tests (STORY-057, S5-B9 report screen), written and approved by the qa-lead, 23 Dec 2026, for the PR that follows #113.
// Once values are read (S5-A12) the old lines can mislead: "No values were read from this report" also shows when saving or reading them failed, "has not read ... yet"
// promises a later reading v1 does not do, and "on the charts" is false for a report without a date (Trends leaves it out, packages/core/src/insights/series.ts).
// Words: docs/design/contracts/S5-A12.md sections 3 and 5. Changes two sentences and ADDS the undated cases. Apply together with the product change: it fails until then.
//
//   node docs/testing/s5-protected-amendments/amend-b9-report-lines-v1.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-report-lines-v1.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const PDF_OLD = 'No values were read from this report. You can open it any time.';
const PDF_NEW = 'The app has no values from this report. If it has test results, check them on your own copy.';
const NOT_OLD = 'The app has not read the values in this file yet.';
const NOT_NEW = 'The app did not read values from this file. If it has test results, check them on your own copy.';
const NO_DATE = 'This report has no date, so its values cannot show in Trends.';
const undated = `  it('STORY-057 AC-6 a report with no date says its values cannot show in Trends, and never that they are on the charts', () => {
    for (const values of [{ read: 4, checked: 4, waiting: 0 }, { read: 5, checked: 3, waiting: 2 }, { read: 5, checked: 0, waiting: 5 }]) {
      const line = at(screen({ documentDate: null, values }), 'report-values-line');
      expect(line).toContain('${NO_DATE}');
      expect(line).not.toMatch(/on the charts/);
    }
  });
`;

const web = 'apps/web/test/STORY-057.document-uploader.test.tsx';
const mobile = 'apps/mobile/test/STORY-057.document-uploader.test.tsx';
// [file, old, new]; each old text must be found exactly once
const edits = [
  [web, `: "${PDF_OLD}"'`, `: "${PDF_NEW}"'`],
  [web, `toContain('${PDF_OLD}')`, `toContain('${PDF_NEW}')`],
  [web, `: "${NOT_OLD}"'`, `: "${NOT_NEW}"'`],
  [web, `toContain('${NOT_OLD}')`, `toContain('${NOT_NEW}')`],
  [web, `  it('STORY-057 AC-6 one value: no "1 values"'`, `${undated}  it('STORY-057 AC-6 one value: no "1 values"'`],
  [mobile, `toContain('${PDF_OLD}')`, `toContain('${PDF_NEW}')`],
  [mobile, `toContain('${NOT_OLD}')`, `toContain('${NOT_NEW}')`],
  [mobile, `  it('STORY-057 AC-6 the values line, five cases'`, `${undated}  it('STORY-057 AC-6 the values line, five cases'`],
  ['e2e/web/STORY-057-report-screen.spec.ts', '/No values were read from this report\\. You can open it any time\\./', '/The app has no values from this report\\. If it has test results, check them on your own copy\\./'],
];
const texts = new Map();
for (const [file, from, to] of edits) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected ${JSON.stringify(from.slice(0, 70))} once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  texts.set(file, text.replace(from, () => to));
}
if (check) { process.stdout.write(`ok: all ${edits.length} old texts found once\n`); process.exit(0); }
for (const [file, text] of texts) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${texts.size} files\n`);
