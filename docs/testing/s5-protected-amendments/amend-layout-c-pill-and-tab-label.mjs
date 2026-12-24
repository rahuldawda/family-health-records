// Amendment (qa-lead), two protected web specs under layout C.
// 1. STORY-028 AC-4: STORY-106 AC1 puts the pill's word in the status onContainer and keeps the fg token on the icon. The test still ties all three
//    colours to their tokens (word, icon, pill) and now checks the word's contrast on the pill (tokens.md: onContainer at least 8.5:1).
// 2. STORY-073 Standard tab bar: each tab now has an icon above its word, so the lines are counted on the word alone (the item's last element).
//    Cut, height, rows and the footer are still measured on the whole item.
//   node docs/testing/s5-protected-amendments/amend-layout-c-pill-and-tab-label.mjs --check   (says whether it applies)
//   ... --try   (writes amended copies, *.amend-try.spec.ts, beside the specs: run them, then delete them)
//   ...         (applies)
import { readFileSync, writeFileSync } from 'node:fs';

const S028 = 'e2e/web/STORY-028-health-summary.spec.ts';
const S073 = 'e2e/web/STORY-073-standard-tab-bar.spec.ts';
const edits = {
  [S028]: [
    [
      `import { chooseLookSql } from './support/look.ts';
`,
      `import { color } from '../../packages/ui/src/tokens.ts';
import { chooseLookSql } from './support/look.ts';
`,
    ],
    [`failChartReads, holdChartReads, oracle, seedSummaryWorld,`, `failChartReads, holdChartReads, oracle, rgb, seedSummaryWorld,`],
    [
      `  const high = await T(page, 'summary-status-K-word').evaluate((e) => getComputedStyle(e).color);
  const low = await T(page, 'summary-status-HDL_C-word').evaluate((e) => getComputedStyle(e).color);
  expect(high).toBe(tokenColor('statusHigh'));
  expect(low).toBe(tokenColor('statusLow'));
  expect(high).not.toBe(low);
`,
      `  // STORY-106 AC1: the word is in the status onContainer on the status container; the icon is in the status fg
  const drawn = (code: string) => T(page, \`summary-status-\${code}-word\`).evaluate((e) => {
    const pill = e.closest('.range-status')!;
    const word = getComputedStyle(e).color;
    const fill = getComputedStyle(pill).backgroundColor;
    const light = (c: string) => c.match(/[\\d.]+/g)!.slice(0, 3).map((v) => { const x = Number(v) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i]!, 0);
    const [a, b] = [light(word), light(fill)];
    return { word, fill, icon: getComputedStyle(pill.querySelector('svg')!).color, contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
  });
  const high = await drawn('K');
  const low = await drawn('HDL_C');
  for (const [got, role] of [[high, 'statusHigh'], [low, 'statusLow']] as const) {
    expect(got.word, role).toBe(rgb(color.light[\`\${role}OnContainer\`]));
    expect(got.fill, role).toBe(rgb(color.light[\`\${role}Container\`]));
    expect(got.icon, role).toBe(tokenColor(role));
    expect(got.contrast, \`\${role} word on its pill\`).toBeGreaterThanOrEqual(8.5);
  }
  expect(high.word).not.toBe(low.word);
  expect(high.icon).not.toBe(low.icon);
`,
    ],
  ],
  [S073]: [
    [
      `        const range = document.createRange(); range.selectNodeContents(el);
`,
      `        const range = document.createRange(); range.selectNodeContents(el.lastElementChild!); // the word, under the icon
`,
    ],
  ],
};

const out = {};
for (const [file, list] of Object.entries(edits)) {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of list) {
    const found = text.split(from).length - 1;
    if (found !== 1) {
      process.stderr.write(`${file}: expected 1 of ${JSON.stringify(from.slice(0, 60))}, found ${found}. Nothing was changed.\n`);
      process.exit(1);
    }
    text = text.replace(from, () => to);
  }
  out[file] = text;
}
if (process.argv.includes('--check')) process.stdout.write('OK: the amendment applies. Nothing was changed.\n');
else for (const [file, text] of Object.entries(out)) {
  const to = process.argv.includes('--try') ? file.replace('.spec.ts', '.amend-try.spec.ts') : file;
  writeFileSync(to, text);
  process.stdout.write(`Wrote ${to}\n`);
}
