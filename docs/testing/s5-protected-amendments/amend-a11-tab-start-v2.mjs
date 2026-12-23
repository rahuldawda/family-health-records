#!/usr/bin/env node
// Amendment to a PROTECTED spec (S5-A11, e2e/web/STORY-014-value-review.spec.ts, "Yes is at most 7 Tab presses"), qa-lead, 23 Dec 2026, PR #125 (job 158269244658, WebKit only). REPLACES amend-a11-tab-start.mjs (a4fca3d1): apply this one only.
// APPROVED BY QA-LEAD, 23 Dec 2026. Matches design-manager's ruling (docs/design/reviews/s5-a11-tab-order.md on docs/design-a11-a12).
// The limit of 7 and its assertion are unchanged; the test is renamed to say where the count starts. What changes is where the count starts: the focus on the title on arrival, where the design spec's order begins (docs/design/web/value-review.md, "Keyboard flow and focus order").
// Why the old start was wrong: after blur() each engine restarts Tab at a different place (react-developer: WebKit at the top of the document; Chromium near the title), so one assertion measured three different things.
// Added so that moving the start loses no coverage: from the top of the document the stops before the page region are exactly the skip link and then Back. A header, a nav or a second button before the title fails here.
// The start is set by focusing <body>, which gives the same starting point in every engine.
// Stated openly: from the top of the document plain Tab reaches Yes on the 8th press (2 before the title + 6); the skip link reaches it with Tab, Enter (the test above this one).
//
//   node docs/testing/s5-protected-amendments/amend-a11-tab-start-v2.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-tab-start-v2.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-014-value-review.spec.ts';
const old = `  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0); });
  expect(await tabsTo(page, 'review-yes', 7)).toBeGreaterThan(0);
`;
const neu = `  // start where a keyboard user starts: the focus is on the title on arrival
  await expect(T(page, 'review-check-title')).toBeFocused();
  await page.evaluate(() => { window.scrollTo(0, 0); });
  expect(await tabsTo(page, 'review-yes', 7)).toBeGreaterThan(0);
  // and nothing else may grow before the title: from the top of the document it is the skip link, Back, then the page region
  await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); window.scrollTo(0, 0); });
  for (const id of ['review-skip-to-buttons', 'review-check-back', 'review-crop']) {
    await page.keyboard.press('Tab');
    await expect(T(page, id)).toBeFocused();
  }
`;
const oldName = "test('STORY-014 AC-1 Yes is at most 7 Tab presses from the start of the page at 1280',";
const newName = "test('STORY-014 AC-1 at 1280 Yes is at most 7 Tab presses from the title, where focus is on arrival; only the skip link and Back come before the page region',";
let text = readFileSync(resolve(root, file), 'utf8');
for (const [from, to] of [[oldName, newName], [old, neu]]) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (check) { process.stdout.write('ok: both old texts are found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
