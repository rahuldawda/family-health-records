#!/usr/bin/env node
// Amendment to the STORY-057 AC-6 browser case (qa-lead, 23 Dec 2026; job 158936292914). The test was wrong, not the screen: after the reload the report's title takes focus (PageTitle, so a
// screen reader reads it first). Back stands above the title, so Tab from there reaches it only after wrapping round, and the list expected it first. The order is still checked exactly:
// the title has focus, Shift+Tab gives Back, then Tab gives the three page links, "See on report" and "Download file". No reliance on how a browser wraps past the last control.
//
//   node docs/testing/s5-protected-amendments/amend-b10-web-tab-order-from-title.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b10-web-tab-order-from-title.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'e2e/web/STORY-057-report-screen.spec.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const pairs = [
  [`    for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); stops.push(await page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? '')); }
    const interactive = stops.filter((s) => s.startsWith('report-'));
    expect([...new Set(interactive)]).toEqual(['report-back', 'report-page-link-1', 'report-page-link-2', 'report-page-link-3', \`report-value-see-\${valueId}\`, 'report-open']);
`, `    const at = () => page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? '');
    // the screen opens with focus on its title; Back is the one stop above it
    await expect(page.getByTestId('report-title')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('report-back')).toBeFocused();
    for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); stops.push(await at()); }
    // from Back to the end of the screen, in order; where the browser goes after the last control (the wrap back to Back) is not part of the claim
    const wrap = stops.indexOf('report-back');
    const interactive = stops.slice(0, wrap < 0 ? stops.length : wrap).filter((s) => s.startsWith('report-'));
    expect(interactive).toEqual(['report-page-link-1', 'report-page-link-2', 'report-page-link-3', \`report-value-see-\${valueId}\`, 'report-open']);
`],
];

let text = readFileSync(path, 'utf8');
for (const [old, neu] of pairs) {
  const found = text.split(old).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found ${found}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => neu);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, text);
process.stdout.write(`amended ${file}\n`);
