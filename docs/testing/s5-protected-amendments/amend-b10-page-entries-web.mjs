#!/usr/bin/env node
// Amendment to ONE PROTECTED e2e case (qa-lead, 23 Dec 2026; STORY-057 AC-6). The page entries of DF-3 are v1 (team lead): `report-page-link-<n>`, "Page 1 of 3", one per stored page
// (docs/design/contracts/S5-B10.md sections 1 and 8, on feat/s5-b10-report-page). The Tab stops of the report screen therefore gain three entries. The case now also asserts their
// names and the reading order of section 8 (a set before, a list now), and presses Tab more often so that the added stops cannot push the last one out of reach. Stricter, not looser.
//   node docs/testing/s5-protected-amendments/amend-b10-page-entries-web.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b10-page-entries-web.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'e2e/web/STORY-057-report-screen.spec.ts';
const edits = [
  [`    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab');`, `    for (let n = 1; n <= 3; n++) await expect(page.getByTestId(\`report-page-link-\${n}\`)).toHaveText(\`Page \${n} of 3\`);
    for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab');`],
  [`    expect(new Set(interactive)).toEqual(new Set(['report-back', 'report-open', \`report-value-see-\${valueId}\`]));`, `    expect([...new Set(interactive)]).toEqual(['report-back', 'report-page-link-1', 'report-page-link-2', 'report-page-link-3', \`report-value-see-\${valueId}\`, 'report-open']);`],
];
let text = readFileSync(resolve(root, F), 'utf8');
for (const [old, neu] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${F}: expected the old text exactly once, found ${n}: ${old.slice(0, 70)}\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => neu);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text);
process.stdout.write(`amended ${F}\n`);
