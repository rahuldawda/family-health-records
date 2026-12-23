#!/usr/bin/env node
// Amendment to two PROTECTED tests (STORY-013.routing, STORY-013 AC-7; STORY-108.picture-pages, STORY-007 AC4), written by document processing for STORY-007, 23 Dec 2026. CHANGED ASSERTIONS: they need the qa-lead.
// Both pin "every removal threshold is null". STORY-007 sets them (team lead: go ahead with option A), so the pins become the exact calibrated values: a later loosening still fails.
// Evidence: fixtures/reports and fixtures/lookalikes (calibration, then held back once) lose no must_keep page (test/golden/STORY-007.lookalikes.test.ts). Nothing about auto-accept changes.
//
//   node docs/testing/s5-protected-amendments/amend-007-removal-thresholds-set.mjs --check
//   node docs/testing/s5-protected-amendments/amend-007-removal-thresholds-set.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const SET = "{ blankInkMax: null, blankTextItemsMax: 0, graphAreaMin: 0.05, graphTextItemsMax: 40, minSignals: 2, maxRemovedFraction: 0.5, removalRateTarget: 0.5 }";

const changes = [
  {
    file: ['packages/core/test/STORY-013.routing', 'test.ts'].join('.'),
    pairs: [
      ['and nothing for scans, photos or removal', 'nothing for scans or photos, and the calibrated removal values (STORY-007)'],
      ["    expect(numbers.sort()).toEqual(['.autoAccept.digital', '.autoAcceptMaxErrorRate']);\n",
        "    expect(numbers.sort()).toEqual(['.autoAccept.digital', '.autoAcceptMaxErrorRate', '.removal.blankTextItemsMax', '.removal.graphAreaMin', '.removal.graphTextItemsMax', '.removal.maxRemovedFraction', '.removal.minSignals', '.removal.removalRateTarget']);\n"],
      ['    expect(Object.values(s.removal).every((x) => x === null)).toBe(true);\n', `    expect(s.removal).toEqual(${SET});\n`],
    ],
  },
  {
    file: ['packages/core/test/STORY-108.picture-pages', 'test.ts'].join('.'),
    pairs: [
      ['With the shipped thresholds nothing is removed by signals at all; with thresholds\n// set,', 'With the shipped thresholds, and with looser\n// ones,'],
      ["the shipped thresholds are all unset, and an image-only page is not removed', () => {\n    expect(Object.values(removalThresholds).every((v) => v === null)).toBe(true);\n",
        `the shipped thresholds are the calibrated ones, and an image-only page is not removed', () => {\n    expect(removalThresholds).toEqual(${SET});\n`],
    ],
  },
];

const out = [];
for (const c of changes) {
  let text = readFileSync(resolve(root, c.file), 'utf8');
  for (const [from, to] of c.pairs) {
    const n = text.split(from).length - 1;
    if (n !== 1) { process.stderr.write(`${c.file}: an old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
    text = text.replace(from, () => to);
  }
  out.push([c.file, text]);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
