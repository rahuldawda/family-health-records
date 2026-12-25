#!/usr/bin/env node
// Amendment for STORY-007 AC7 under OD-041 (only blank pages are removed). Changed assertions and a changed fixture: the qa-lead decides.
// What changes:
//  - the expected sentence says "blank page(s)", not "blank or graph page(s)": two i18n key tests, the web optimise spec, the Maestro flow;
//  - AC7 is run with TWO blank pages: the web spec, the flow, its driver STORY-001-upload.sh, scripts/ci/s5a7-checks.sh and docs/CI.md use fixtures/page-removal/pr01 (before: fx18, one blank page);
//  - stricter: the web spec pins the exact sentences and the row's counts (2 removed, 3 pages; before: any number above 0);
//  - the flow's sizes line: pr01 reads "Made smaller: 6 KB to 5 KB." (fx18 read "File size: 6 KB. It stays about the same."), as computed by apps/mobile/test/STORY-007.two-blank-pages.test.ts.
// Applies before or after amend-story-117-saved-screen-scroll.mjs (the two touch different lines of the flow).
//
//   node docs/testing/s5-protected-amendments/amend-007-blank-words.mjs --check
//   node docs/testing/s5-protected-amendments/amend-007-blank-words.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const WEB_KEYS = 'packages/i18n/test/STORY-006.upload-keys.test.ts';
const PHONE_KEYS = 'packages/i18n/test/STORY-001.upload-android-keys.test.ts';
const SPEC = 'e2e/web/STORY-006-optimise.spec.ts';
const FLOW = 'e2e/mobile/STORY-007-page-removal.yaml';
const DRIVER = 'e2e/mobile/STORY-001-upload.sh';
const CHECKS = 'scripts/ci/s5a7-checks.sh';
const CIDOC = 'docs/CI.md';
const OLD = 'fixtures/reports/fx18-cover-summary-blank-removed-digital';
const NEW = 'fixtures/page-removal/pr01-two-blank-pages-digital';

// In the flow, ${REMOVED} is Maestro's variable and every backslash is doubled: these strings are not JavaScript templates.
const REMOVED = '$' + '{REMOVED}';

const edits = [
  [WEB_KEYS, '"2 pages removed (blank or graph pages)" and one page the singular', '"2 pages removed (blank pages)" and one page the singular'],
  [WEB_KEYS, "toBe('2 pages removed (blank or graph pages).')", "toBe('2 pages removed (blank pages).')"],
  [PHONE_KEYS, "toBe('2 pages removed (blank or graph pages).')", "toBe('2 pages removed (blank pages).')"],

  [SPEC, 'STORY-007 AC7 a fixture with pages that hold nothing: the note "N pages removed (blank or graph pages)" and the kept pages', 'STORY-007 AC7 a fixture with two blank pages: the note "2 pages removed (blank pages)" and the kept pages'],
  [SPEC, "FX('fx18-cover-summary-blank-removed-digital/report.pdf'), fam.owner.profileId)).toBe('review');\n    const removed", "FX('../page-removal/pr01-two-blank-pages-digital/report.pdf'), fam.owner.profileId)).toBe('review');\n    const removed"],
  [SPEC, String.raw`await expect(removed).toContainText(/\d+ pages? removed \(a? ?blank or graph pages?\)/); await expect(page.getByTestId('upload-kept-pages')).toContainText(/\d+ pages? kept/);`,
    "await expect(removed).toContainText('2 pages removed (blank pages).'); await expect(page.getByTestId('upload-kept-pages')).toContainText('3 pages kept.');"],
  [SPEC, 'expect(Number(row[0])).toBeGreaterThan(0); expect(Number(row[1])).toBeGreaterThan(0);', 'expect(Number(row[0])).toBe(2); expect(Number(row[1])).toBe(3);'],

  [FLOW, 'a fixture with a blank page shows "1 page removed (a blank or graph page)." before saving', 'a fixture with two blank pages shows "2 pages removed (blank pages)." before saving'],
  [FLOW, 'fx18-cover-summary-blank-removed-digital (only its blank page 3 is removed)', 'fixtures/page-removal/pr01-two-blank-pages-digital (only its blank pages 2 and 5 are removed)'],
  [FLOW, 'REMOVED = the number of removed pages (1), KEPT = pages kept (3).', 'REMOVED = the number of removed pages (2), KEPT = pages kept (3).'],
  [FLOW, REMOVED + String.raw` page removed \\(a blank or graph page\\)\\.`, REMOVED + String.raw` pages removed \\(blank pages\\)\\.`],
  [FLOW, String.raw`# the sizes line (STORY-006): this small file reads 6 KB before and after the blank page goes, so the review says it stays about the same, never "Made smaller: 6 KB to 6 KB."
- assertVisible:
    id: upload-same-size
    text: "File size: 6 KB\\. It stays about the same\\."
- assertNotVisible:
    id: upload-made-smaller
`, String.raw`# the sizes line (STORY-006): this small file reads 6 KB before and 5 KB after the two blank pages go
- assertVisible:
    id: upload-made-smaller
    text: "Made smaller: 6 KB to 5 KB\\."
- assertNotVisible:
    id: upload-same-size
`],

  [DRIVER, `adb push ${OLD}/report.pdf /sdcard/Download/fhr-fixture-removal.pdf`, `adb push ${NEW}/report.pdf /sdcard/Download/fhr-fixture-removal.pdf`],

  [CHECKS, '# "Removed" and "kept" pages of fx18 come from its expected.json', '# "Removed" and "kept" pages of pr01 come from its expected.json'],
  [CHECKS, `readFileSync("${OLD}/expected.json", "utf8")`, `readFileSync("${NEW}/expected.json", "utf8")`],
  [CHECKS, 'a7_step "page counts of fx18"', 'a7_step "page counts of pr01"'],
  [CHECKS, `adb push ${OLD}/report.pdf /sdcard/Download/fhr-fixture-removal.pdf`, `adb push ${NEW}/report.pdf /sdcard/Download/fhr-fixture-removal.pdf`],

  [CIDOC, "`REMOVED` and `KEPT` come from fx18's `expected.json`", "`REMOVED` and `KEPT` come from the `expected.json` of `fixtures/page-removal/pr01-two-blank-pages-digital`"],
];

const texts = new Map();
let failed = false;
for (const [file, old, next] of edits) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: an old text occurs ${n} times, not once: ${JSON.stringify(old.slice(0, 60))}\n`); failed = true; texts.set(file, text); continue; }
  texts.set(file, text.replace(old, () => next));
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text] of texts) {
  if (!check) writeFileSync(resolve(root, file), text);
  process.stdout.write(`${check ? 'ok' : 'amended'}: ${file}\n`);
}
if (check) process.stdout.write('nothing was changed\n');
