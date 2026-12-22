#!/usr/bin/env node
// Amendment to THREE PROTECTED unit tests (qa-lead, 22 Dec 2026), clinical decision M3 (docs/clinical/S5-B7-converted-range.md), an expected-value change:
// a converted point shows the range AS PRINTED, then "about N" with the printed bound's significant figures: "report range under 2.6 mmol/L as printed, about 100 mg/dL", never "under 101".
//  - packages/core/test/STORY-026.point-sentence.test.ts: the old `bandLabel(... printed ...)` case ("Report range under 101 mg/dL, converted from the printed under 2.6 mmol/L") is replaced by
//    `convertedBandLabel` for 2.6 mmol/L giving "about 100 mg/dL", the same with one more printed figure, and `approxBound` cases, the printed bound given as TEXT so a trailing zero counts ("2.6" -> 100, "3.7" -> 140, "3.4" -> 130, "5.2" glucose -> 94, "1.0" -> 39, "2.60" -> 101, "100" counts its zeros, three figures, minimum two -> 3870, "150" x 0.01129 -> 1.69, "0.85" -> 33). The plain
//    `bandLabel` cases (no conversion) are untouched.
//  - apps/web/test and apps/mobile/test STORY-094.reported-as.test.tsx: the card's range line is the printed range then "about 100 mg/dL"; "under 101" is asserted absent; the printed unit is now shown there.
//   node docs/testing/s5-protected-amendments/amend-b7-converted-range-m3.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-converted-range-m3.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const RANGE_NEW = 'Report range under 2.6 mmol/L as printed, about 100 mg/dL';
const uiEdits = [
  ["rangeText: 'Report range under 101 mg/dL' });", `rangeText: '${RANGE_NEW}' });`],
  ["  it('STORY-094 AC2 the shown range is the converted one, and the printed one is not shown as if converted', () => {\n    const html = details([conv]);\n    expect(text(byId(html, 'trend-detail-range-c-1'))).toBe('Report range under 101 mg/dL');\n    expect(text(byId(html, 'trend-detail-range-c-1'))).not.toMatch(/mmol/);\n  });\n",
   `  it('STORY-094 AC2 (clinical M3) the range is shown as printed, then "about" our figure with the significant figures of the printed bound: never "under 101"', () => {\n    const html = details([conv]);\n    expect(text(byId(html, 'trend-detail-range-c-1'))).toBe('${RANGE_NEW}');\n    expect(text(byId(html, 'trend-detail-range-c-1'))).toMatch(/^Report range under 2\\.6 mmol\\/L as printed, about 100 mg\\/dL$/);\n    expect(pageText(html)).not.toMatch(/under 101/);\n  });\n`],
];
const jobs = [
  { file: 'packages/core/test/STORY-026.point-sentence.test.ts', edits: [
    ["import { bandLabel, pointLabel, pointSentence } from '../src/insights/point-text.ts';", "import { approxBound, bandLabel, convertedBandLabel, pointLabel, pointSentence } from '../src/insights/point-text.ts';"],
    ["  it('STORY-094 AC2 a converted range says so, with the printed range and its own unit (never a silent conversion)', () => {\n    expect(bandLabel({ markerName: 'LDL cholesterol', band: { low: null, high: 101 }, unit: 'mg/dL', printed: { text: 'under 2.6', unit: 'mmol/L' } }))\n      .toBe('Report range under 101 mg/dL, converted from the printed under 2.6 mmol/L');\n  });\n",
     "  it('STORY-094 AC2 (clinical M3) a converted range is the printed range as printed, then \"about\" our figure: 2.6 mmol/L gives \"about 100 mg/dL\", never \"under 101\"', () => {\n"
     + "    const s = convertedBandLabel({ markerName: 'LDL cholesterol', printed: { text: 'under 2.6', unit: 'mmol/L' }, approx: '100 mg/dL' });\n"
     + "    expect(s).toBe('LDL cholesterol: report range under 2.6 mmol/L as printed, about 100 mg/dL');\n    expect(s).not.toMatch(/101/);\n  });\n"
     + "  it('STORY-094 AC2 (clinical M3) with no converted figure the label is the printed range alone; the printed range always comes first, in its own unit', () => {\n"
     + "    expect(convertedBandLabel({ markerName: 'LDL cholesterol', printed: { text: 'under 2.6', unit: 'mmol/L' }, approx: null })).toBe('LDL cholesterol: report range under 2.6 mmol/L as printed');\n  });\n"
     + "  it.each([[2.6 * 38.67, '2.6', 100], [3.7 * 38.67, '3.7', 140], [3.4 * 38.67, '3.4', 130], [5.2 * 18.018, '5.2', 94], [1.0 * 38.67, '1.0', 39], [2.6 * 38.67, '2.60', 101], [100 * 38.67, '100', 3870], [150 * 0.01129, '150', 1.69], [0.85 * 38.67, '0.85', 33]])('STORY-094 AC2 (clinical M3) %s converted from the printed text \"%s\" keeps the printed figures: about %s', (converted, printed, want) => {\n    expect(approxBound(converted, printed)).toBe(want);\n  });\n"],
  ] },
  { file: 'apps/web/test/STORY-094.reported-as.test.tsx', edits: uiEdits },
  { file: 'apps/mobile/test/STORY-094.reported-as.test.tsx', edits: uiEdits },
];

const problems = [];
const texts = jobs.map((j) => {
  const t = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = t.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  return t;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => { let t = texts[i]; for (const [o, n] of j.edits) t = t.replace(o, () => n); writeFileSync(resolve(root, j.file), t); process.stdout.write(`amended ${j.file}\n`); });
