#!/usr/bin/env node
// Amendment for the accurate range bar (STORY-130, OD-059, docs/clinical/range-bar.md; branch feat/range-bar). FOR THE QA-LEAD: assertions change.
// The protected tests of STORY-107 fix the old rule C1 ("every value outside the range has one place"), the circle, and a line in the Trends list and on the check screen. All three are replaced.
// Script by the ui-frontend-engineer; nothing is applied.
//
// Every changed assertion:
//  packages/core/test/STORY-107.range-line-layout.test.ts
//   1. The third argument is the size ('card', 'calm', 'table'), not the marker's width.
//   2. AC1 inside: the mark is always whole inside the band, so 100, 150 and 200 in 100 to 200 stand at 43, 160 and 277 (were 40, 160, 280); two more fields (track, beyond) may be there.
//   3. AC1 (C1) above and below: "the same one place" becomes "further out stands further out, up to one range width; beyond it the same place with a double arrow".
//   4. AC1 Calm: the new places at 400 wide.
//   5. AC2 upper limit only: 0 to the limit fills the band; 150 under 200 stands at 211 (was 212.5), 200 at 277; a value under 0 stays at half a mark (3, was 10).
//   6. AC2 above an upper limit, below a lower limit: as 3.
//   7. AC2 lower limit only: twice the limit is the end of the band; 60 over 40 stands at 111.5, and 4000 at the end, W - 3.
//   8. AC3: a strict "< 200" with 200 judged High leaves the "no line" list and gets a bar (team lead); two rows join the list instead: a negative single limit, and a printed H on 200 in "100 - 200".
//   9. AC4: unchanged but for 1.
//  apps/web/test/STORY-107.range-line.test.tsx
//  10. AC5 Calm is 28 high (was 32). In range is an upright mark (was a circle).
//  apps/mobile/test/STORY-107.range-line.test.tsx
//  11. AC5 Calm is 28 high (was 32). In range is a path (was a circle).
//  e2e/web/STORY-107-value-rows.spec.ts
//  12. AC7 TR-1: no bar in any row of the Trends list (was: the line on the side the word says; that check is now on Home, e2e/web/STORY-130-range-bar.spec.ts).
//  13. AC7 print: the visible bar is looked for on Home (was Trends).
//  14. AC8 VR-2: the check screen has no bar (was: visible).
//  e2e/web/STORY-107-trends-wide.dev.spec.ts
//  15. AC7: the range words are waited for in place of the line, and there is no line to measure. The pills are checked as before.
//  apps/web/test/STORY-028.summary-slot.test.tsx
//  16. The card's name must start with its visible text: the limits drawn under the bar are left out of that text. They are part of the picture, and the range words right after them say
//      the same; in the name they would be read twice. The rest of the assertion stays.
//
//   node docs/testing/s5-protected-amendments/amend-s130-range-bar.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s130-range-bar.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// [file, [[old, new]]]; each old text is in the file exactly once
const PLAN = [
  ['packages/core/test/STORY-107.range-line-layout.test.ts', [
    [`// STORY-107 AC1 to AC4 (tokens.md 4.3): where the marker of the range line sits, and when there is no line.
// Contract for the builder: rangeLineLayout(row, width, markerWidth), exported by @fhr/core, returns null (no line) or
// { markerX, segmentStart, segmentEnd, openStart, openEnd }.`,
    `// STORY-107 AC1 to AC4 as changed by STORY-130 (OD-059, tokens.md 4.3): where the marker of the range line sits, and when there is no line.
// Contract for the builder: rangeLineLayout(row, width, size), exported by @fhr/core, returns null (no line) or
// { markerX, segmentStart, segmentEnd, openStart, openEnd, beyond, ... }.`],
    ['interface Layout { markerX: number; segmentStart: number; segmentEnd: number; openStart: boolean; openEnd: boolean }',
      "interface Layout { markerX: number; segmentStart: number; segmentEnd: number; openStart: boolean; openEnd: boolean; beyond: 'low' | 'high' | null }\ntype Size = 'table' | 'card' | 'calm';"],
    ['const layout = (row: Row, width = W, marker = M): Layout | null =>', "const layout = (row: Row, width = W, size: Size = 'card'): Layout | null =>"],
    ['(r: Row, w: number, m: number) => Layout | null }).rangeLineLayout(row, width, marker);', '(r: Row, w: number, s: Size) => Layout | null }).rangeLineLayout(row, width, size);'],
    [`const M = 20;
const BELOW = 40 - M / 2 - 4;
const ABOVE = W - 40 + M / 2 + 4;
`, `/** Half the upright mark, and the nearest and furthest distance of a triangle's centre from the band, for a card of this width with two limits and with one. */
const HALF = 3;
const NEAR = 3 + 16 / 2;
const TRAVEL = { two: (W - 16 - 6 - 3 - 16 - 18) / 2, one: (W - 6 - 3 - 16 - 18) / 2 };
/** How far beyond the band the marker stands. */
const out = (l: Layout | null) => (l ? (l.markerX > l.segmentEnd ? l.markerX - l.segmentEnd : l.segmentStart - l.markerX) : NaN);
`],
    ["it.each([['100', 40], ['150', 40 + 0.5 * (W - 80)], ['200', W - 40]])", "it.each([['100', 40 + HALF], ['150', W / 2], ['200', W - 40 - HALF]])"],
    ["expect(layout(row(v, 100, 200, 'in_range'))).toEqual({ markerX: x, segmentStart: 40, segmentEnd: W - 40, openStart: false, openEnd: false });",
      "expect(layout(row(v, 100, 200, 'in_range'))).toMatchObject({ markerX: x, segmentStart: 40, segmentEnd: W - 40, openStart: false, openEnd: false, beyond: null });"],
    [`  it.each(['200.1', '900', '20000'])('STORY-107 AC1 (C1) every value above the range has the same one place: %s', (v) => {
    expect(layout(row(v, 100, 200, 'high'))?.markerX).toBe(ABOVE);
  });
  it.each(['99.9', '3', '0.001'])('STORY-107 AC1 (C1) every value below the range has the same one place: %s', (v) => {
    expect(layout(row(v, 100, 200, 'low'))?.markerX).toBe(BELOW);
  });
`, `  it.each([['200.1', 0.001, null], ['250', 0.5, null], ['300', 1, null], ['900', 1, 'high'], ['20000', 1, 'high']] as const)('STORY-107 AC1 (OD-059) above the range the place says how far, up to one range width, then a double arrow: %s', (v, t, beyond) => {
    const l = layout(row(v, 100, 200, 'high'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.two, 6);
    expect(l?.beyond).toBe(beyond);
  });
  it.each([['99.9', 0.001, null], ['50', 0.5, null], ['-3', 1, 'low'], ['-5000', 1, 'low']] as const)('STORY-107 AC1 (OD-059) below the range the same, mirrored: %s', (v, t, beyond) => {
    const l = layout(row(v, 100, 200, 'low'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.two, 6);
    expect(l?.beyond).toBe(beyond);
  });
`],
    ["it('STORY-107 AC1 the positions follow the width and the marker width (Calm)', () => {", "it('STORY-107 AC1 the positions follow the width and the size (Calm)', () => {"],
    ["expect(layout(row('900', 100, 200, 'high'), 400, 24)?.markerX).toBe(400 - 40 + 12 + 4);", "expect(layout(row('900', 100, 200, 'high'), 400, 'calm')?.markerX).toBe(400 - 22 - 10);"],
    ["expect(layout(row('150', 100, 200, 'in_range'), 400, 24)).toMatchObject(", "expect(layout(row('150', 100, 200, 'in_range'), 400, 'calm')).toMatchObject("],
    ['  const span = W - 40 - M / 2;\n', ''],
    ["expect(layout(row('150', null, 200, 'in_range'))).toEqual({ markerX: (W - 40) - (50 / 200) * span, segmentStart: 0, segmentEnd: W - 40, openStart: true, openEnd: false });",
      "expect(layout(row('150', null, 200, 'in_range'))).toMatchObject({ markerX: HALF + (150 / 200) * (W - 40 - 2 * HALF), segmentStart: 0, segmentEnd: W - 40, openStart: true, openEnd: false, beyond: null });"],
    ["{ refText: 'Up to 200' }))?.markerX).toBe(W - 40);", "{ refText: 'Up to 200' }))?.markerX).toBe(W - 40 - HALF);"],
    ["expect(layout(row('-900', null, 200, 'in_range'))?.markerX).toBe(M / 2);", "expect(layout(row('-900', null, 200, 'in_range'))?.markerX).toBe(HALF);"],
    [`  it.each(['201', '99999'])('STORY-107 AC2 above an upper limit is one fixed place: %s', (v) => {
    expect(layout(row(v, null, 200, 'high'))?.markerX).toBe(ABOVE);
  });`, `  it.each([['201', 0.005, null], ['300', 0.5, null], ['401', 1, 'high'], ['99999', 1, 'high']] as const)('STORY-107 AC2 (OD-059) above an upper limit the place says how far, up to twice the limit: %s', (v, t, beyond) => {
    const l = layout(row(v, null, 200, 'high'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.one, 6);
    expect(l?.beyond).toBe(beyond);
  });`],
    ["expect(layout(row('60', 40, null, 'in_range'))).toEqual({ markerX: 40 + (20 / 40) * span, segmentStart: 40, segmentEnd: W, openStart: false, openEnd: true });",
      "expect(layout(row('60', 40, null, 'in_range'))).toMatchObject({ markerX: 40 + HALF + (20 / 40) * ((W - 40 - 2 * HALF) / 2), segmentStart: 40, segmentEnd: W, openStart: false, openEnd: true, beyond: null });"],
    ["expect(layout(row('4000', 40, null, 'in_range'))?.markerX).toBe(W - M / 2);", "expect(layout(row('4000', 40, null, 'in_range'))?.markerX).toBe(W - HALF);"],
    [`  it.each(['39', '1'])('STORY-107 AC2 below a lower limit is one fixed place: %s', (v) => {
    expect(layout(row(v, 40, null, 'low'))?.markerX).toBe(BELOW);
  });`, `  it.each([['39', 0.025, null], ['10', 0.75, null], ['-1', 1, 'low']] as const)('STORY-107 AC2 (OD-059) below a lower limit the place says how far: %s', (v, t, beyond) => {
    const l = layout(row(v, 40, null, 'low'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.one, 6);
    expect(l?.beyond).toBe(beyond);
  });`],
    [`    ['strict "< 200" and a value of 200 judged High', row('200', null, 200, 'high')],
  ])('STORY-107 AC3 %s: no line', (_name, r) => expect(layout(r)).toBeNull());`,
    `    ['a negative single limit', row('-3', -2, null, 'low')],
    ['High flag on the upper limit of a range that includes it', row('200', 100, 200, 'high')],
  ])('STORY-107 AC3 %s: no line', (_name, r) => expect(layout(r)).toBeNull());
  it('STORY-107 AC3 (STORY-130) strict "< 200" and a value of 200 judged High: right at the limit, outside', () => expect(out(layout(row('200', null, 200, 'high')))).toBe(NEAR));`],
  ]],
  ['apps/web/test/STORY-107.range-line.test.tsx', [
    ["it.each([['standard', '24'], ['calm', '32']] as const)", "it.each([['standard', '24'], ['calm', '28']] as const)"],
    ["['in_range', '150', 'circle']", "['in_range', '150', 'upright']"],
  ]],
  ['apps/mobile/test/STORY-107.range-line.test.tsx', [
    ["it.each([['standard', '24'], ['calm', '32']] as const)", "it.each([['standard', '24'], ['calm', '28']] as const)"],
    ["['in_range', '150', 'statusInRange', 'circle']", "['in_range', '150', 'statusInRange', 'path']"],
  ]],
  ['e2e/web/STORY-107-value-rows.spec.ts', [
    ['// New test ids (contract for the builder): trends-row-status-<code>, trends-row-rangeline-<code>, trends-row-range-<code>, review-read-status,\n// review-read-rangeline (each line with `-segment` and `-marker`, as RangeLine\'s own contract), trend-latest.',
      '// New test ids (contract for the builder): trends-row-status-<code>, trends-row-range-<code>, review-read-status, trend-latest. STORY-130: no range line in the Trends list and on the check screen.'],
    [`/** Which side of the segment the marker's centre is on, as drawn. */
async function side(page: Page, id: string): Promise<'below' | 'inside' | 'above'> {
  const m = (await page.getByTestId(\`\${id}-marker\`).boundingBox())!;
  const s = (await page.getByTestId(\`\${id}-segment\`).boundingBox())!;
  const x = m.x + m.width / 2;
  return x < s.x - 0.5 ? 'below' : x > s.x + s.width + 0.5 ? 'above' : 'inside';
}
`, ''],
    ["test('STORY-107 AC7 AC3 TR-1: every test row says its status, shows its range words, and draws the line on the side the word says (web)'", "test('STORY-107 AC7 TR-1: every test row says its status and shows its range words, and no row has a range line (web)'"],
    ['  let lines = 0;\n', ''],
    [`    const line = page.getByTestId(\`trends-row-rangeline-\${code}\`);
    if (latest.status === 'no_range') { await expect(line).toHaveCount(0); continue; }
    if (await line.count()) {
      lines += 1;
      expect(await side(page, \`trends-row-rangeline-\${code}\`), code).toBe(({ high: 'above', low: 'below', in_range: 'inside' } as const)[latest.status]);
    }
  }
  expect(lines, 'rows with one printed range draw it').toBeGreaterThan(0);
`, `  }
  await expect(page.locator('[data-testid*="rangeline"]')).toHaveCount(0);
`],
    [`draw no range line (web)', async ({ page }) => {
  await trends(page);
`, `draw no range line (web)', async ({ page }) => {
  await seedTrendsWorld(db());
  await signInAs(page, 'owner');
`],
    ["    await expect(page.getByTestId('review-read-rangeline')).toBeVisible();\n", "    await expect(page.locator('[data-testid*=\"rangeline\"]')).toHaveCount(0);\n"],
    ['pill and line in "Read as", the "No" border', 'the pill and no line in "Read as", the "No" border'],
  ]],
  ['e2e/web/STORY-107-trends-wide.dev.spec.ts', [
    [`on a tablet and a desktop window the Trends rows stay one column, so the range line runs across the row and
// no pill is squeezed.`, `on a tablet and a desktop window the Trends rows stay one column, so no pill is squeezed.
// STORY-130: the list has no range line.`],
    ['the line runs across the row and nothing is squeezed (web)', 'nothing is squeezed (web)'],
    ["page.getByTestId('trends-row-rangeline-LDL_C')", "page.getByTestId('trends-row-range-LDL_C')"],
    [`      const s = getComputedStyle(row);
      const inner = row.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      const line = row.querySelector('.range-line');
`, ''],
    ['        lineShort: line ? inner - line.getBoundingClientRect().width : 0,\n', "        lines: row.querySelectorAll('.range-line').length,\n"],
    ['expect([r.lineShort <= 1, r.outside, r.tall], r.id!).toEqual([true, 0, 0]);', 'expect([r.lines, r.outside, r.tall], r.id!).toEqual([0, 0, 0]);'],
  ]],
  ['apps/web/test/STORY-028.summary-slot.test.tsx', [
    ['    const visible = norm(text(inner!));\n',
      `    // STORY-130: the limits under the range bar belong to the picture (the range words say them), so they are no part of the label
    const limits = text(byId(html, 'summary-rangeline-LDL_C-limits'));
    const visible = norm(text(inner!).replace(limits, ' '));
`],
  ]],
];

const out = [];
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  if (subs.every(([a]) => !text.includes(a))) { out.push([path, null, file]); continue; }
  for (const [a, b] of subs) {
    const found = text.split(a).length - 1;
    if (found !== 1) { process.stderr.write(`${file}: expected once, found ${found} times: "${a.slice(0, 90)}"; nothing written\n`); process.exit(1); }
    text = text.split(a).join(b);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
