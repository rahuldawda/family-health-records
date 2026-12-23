#!/usr/bin/env node
// Amendment for STORY-007 "only provably blank pages go" (qa-lead, 23 Dec 2026, on feat/story-007-page-removal c24b0780; team lead's ruling).
// The product no longer removes graph, summary, cover or disclaimer pages. NOT MET by this: STORY-007 AC-3 and REQ-004 where they ask for graph and summary pages to be removed (REQ-004 is the owner's text and is being
// asked), and AC-7's "2 removable pages" holds only for blank pages. These tests pin what is built; they are not proof of those words. Screen and policy wording are not touched.
// What changes, and what gets stricter:
//  - STORY-013 AC-7 and STORY-108 "all unset": the shipped removal block is pinned value by value (before: all null).
//  - golden removal-harness: passes `provablyBlank` and `pictures`, as the apps do (without them nothing is removed and the golden test would check nothing).
//  - golden page-removal-drops AC3: the rate is over listed pages of kind "blank", at least one is listed, and NEW: every removed page is of kind "blank".
//  - Maestro STORY-007 and s5a7-checks a7_page_counts: 1 page removed, 3 kept (fx18; before 3 and 1), with the singular and plural words the app shows.
//  - web STORY-108 AC2: exactly 1 page is removed (before: more than 0), and only blank pages shift the page numbers.
//
//   node docs/testing/s5-protected-amendments/amend-007-blank-pages-only.mjs --check
//   node docs/testing/s5-protected-amendments/amend-007-blank-pages-only.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const REMOVAL = '{ blankOnly: true, blankInkMax: null, blankTextItemsMax: null, graphAreaMin: null, graphTextItemsMax: null, minSignals: 2, maxRemovedFraction: 0.5, removalRateTarget: 0.5 }';
const ROUTING = 'packages/core/test/STORY-013.routing.test.ts';
const PICTURES = 'packages/core/test/STORY-108.picture-pages.test.ts';
const HARNESS = 'packages/core/test/golden/removal-harness.ts';
const DROPS = 'packages/core/test/golden/STORY-007.page-removal-drops.test.ts';
const FLOW = 'e2e/mobile/STORY-007-page-removal.yaml';
const CHECKS = 'scripts/ci/s5a7-checks.sh';
const WEB = 'e2e/web/STORY-108-values-to-database.spec.ts';

const edits = [
  [ROUTING, "numbers only at autoAccept.digital and autoAcceptMaxErrorRate (O1, 22 Dec 2026), and nothing for scans, photos or removal', () => {",
    "numbers only at autoAccept.digital, autoAcceptMaxErrorRate (O1, 22 Dec 2026) and the blank-pages-only removal rule, and nothing for scans or photos', () => {"],
  [ROUTING, "expect(numbers.sort()).toEqual(['.autoAccept.digital', '.autoAcceptMaxErrorRate']);",
    "expect(numbers.sort()).toEqual(['.autoAccept.digital', '.autoAcceptMaxErrorRate', '.removal.maxRemovedFraction', '.removal.minSignals', '.removal.removalRateTarget']);"],
  [ROUTING, 'expect(Object.values(s.removal).every((x) => x === null)).toBe(true);', `expect(s.removal).toEqual(${REMOVAL});`],

  [PICTURES, "it('STORY-108 STORY-007 the shipped thresholds are all unset, and an image-only page is not removed', () => {",
    "it('STORY-108 STORY-007 the shipped thresholds remove only provably blank pages, and an image-only page is not removed', () => {"],
  [PICTURES, 'expect(Object.values(removalThresholds).every((v) => v === null)).toBe(true);', `expect(removalThresholds).toEqual(${REMOVAL});`],

  [HARNESS, "import { planRemoval, type RemovalPlan } from '../../src/extraction/removal.ts';\n",
    "import { planRemoval, type RemovalPlan } from '../../src/extraction/removal.ts';\nimport { paintsPicture } from '../../src/extraction/text-source.ts';\nimport { blankPages } from '../../src/pdf/blank.ts';\nimport { pageImages } from '../../src/pdf/graphics.ts';\n"],
  [HARNESS, `  const pages = await pagesOf(bytesOf(fx));
  const evidence = pages.map((p) => evidenceOf({ text: p.text as never, graphicsAreaFraction: p.graphicsAreaFraction, inkCoverage: null, textState: 'ok' }));
`, `  const bytes = bytesOf(fx);
  const [pages, drawn, blank] = [await pagesOf(bytes), await pageImages(bytes), await blankPages(bytes)];
  const hasText = pages.some((p) => p.text.items.length > 0);
  const evidence = pages.map((p, i) => evidenceOf({ text: p.text as never, graphicsAreaFraction: p.graphicsAreaFraction, inkCoverage: null, textState: hasText ? 'ok' : 'too_little', pictures: paintsPicture(drawn.ok ? drawn.pages[i] : null), provablyBlank: blank.ok && blank.blank[i] === true }));
`],

  [DROPS, "// STORY-007 AC3 (golden, S5-A4): the pages `expected.json` lists in `expected_removed_pages` (a cover, a blank page, a text-only overview, a graph-only page) are removed at a rate of at least the target in the\n",
    "// STORY-007 AC3 (golden, S5-A4; narrowed 23 Dec 2026 to provably blank pages): the BLANK pages `expected.json` lists in `expected_removed_pages` are removed at a rate of at least the target in the\n"],
  [DROPS, "it('STORY-007 AC3 the removal rate over the listed pages is at least", "it('STORY-007 AC3 the removal rate over the listed blank pages is at least"],
  [DROPS, "      for (const p of fx.expected.expected_removed_pages) { listed++; if (plan.remove.includes(p)) removed++; }\n",
    `      const kindOf = (p: number) => fx.expected.pages.find((x) => x.page === p)!.kind;
      for (const p of plan.remove) expect(kindOf(p), \`\${fx.id} page \${p}: only blank pages go\`).toBe('blank');
      for (const p of fx.expected.expected_removed_pages.filter((n) => kindOf(n) === 'blank')) { listed++; if (plan.remove.includes(p)) removed++; }
`],
  [DROPS, '    const rate = removed / listed;\n', "    expect(listed, 'the answer key lists a blank page').toBeGreaterThan(0);\n    const rate = removed / listed;\n"],

  [FLOW, '# STORY-007 AC7 on Android (S5-A7): a fixture with removable pages shows "N pages removed (blank or graph pages)." before saving, then the pages kept. UNRUN until the screens exist.\n',
    '# STORY-007 AC7 on Android (S5-A7): a fixture with a blank page shows "1 page removed (a blank or graph page)." before saving, then the pages kept. Only provably blank pages are removed (23 Dec 2026).\n'],
  [FLOW, '(its expected.json removes pages 1, 3 and 4)', '(only its blank page 3 is removed)'],
  [FLOW, 'env WHO, PERSON_ID, REMOVED = the number of removed pages (3), KEPT = pages kept (1).', 'env WHO, PERSON_ID, REMOVED = the number of removed pages (1), KEPT = pages kept (3).'],
  [FLOW, 'text: "${REMOVED} pages removed \\\\(blank or graph pages\\\\)\\\\."', 'text: "${REMOVED} page removed \\\\(a blank or graph page\\\\)\\\\."'],
  [FLOW, 'text: "${KEPT} page kept\\\\."', 'text: "${KEPT} pages kept\\\\."'],

  [CHECKS, '# "Removed" and "kept" pages of fx18 come from its expected.json (pages with must_keep false, and true).\n',
    '# "Removed" and "kept" pages of fx18 come from its expected.json: only blank pages are removed (STORY-007, 23 Dec 2026), every other page is kept.\n'],
  [CHECKS, `    const keep = d.pages.filter((p) => p.must_keep).length;
    console.log(d.pages.length - keep); console.log(keep);'`, `    const gone = d.pages.filter((p) => !p.must_keep && p.kind === "blank").length;
    console.log(gone); console.log(d.pages.length - gone);'`],

  [WEB, 'interface Fixture { document: { date: string }; expected_removed_pages: number[];', 'interface Fixture { document: { date: string }; expected_removed_pages: number[]; pages: { page: number; kind: string }[];'],
  [WEB, `  expect(removed).toBeGreaterThan(0);
  const newPage = (old: number) => old - e.expected_removed_pages.filter((p) => p < old).length;`, `  const blank = e.expected_removed_pages.filter((n) => e.pages.find((x) => x.page === n)!.kind === 'blank');
  expect(blank.length).toBe(1);
  expect(removed).toBe(blank.length);
  const newPage = (old: number) => old - blank.filter((p) => p < old).length;`],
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
