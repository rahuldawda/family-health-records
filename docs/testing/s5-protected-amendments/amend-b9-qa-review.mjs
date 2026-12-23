#!/usr/bin/env node
// Amendment to PROTECTED S5-B9 / STORY-073 tests (qa-lead, 22 Dec 2026), from web-qa's review. Apply AFTER amend-b9-qa-fixes.mjs (the 073 edit builds on its text); --check says so if it was not.
//   1. STORY-073 W-2 (narrows the skip): the `documents` reads that amend-b9-qa-fixes lets through are now allowed only after the Reports tap (a flag set just before that click). A documents read on any other
//      tab change, or before the Reports tap, counts again.
//   2. STORY-071 (adds assertions): Activity with report rows is axe-checked and checked for sideways scroll at 360, 768 and 1280 (the plan's widths), not only at 640.
//   3. STORY-025 "Everyone" (adds an assertion): the rows name both people, not only "some person row exists".
//   node docs/testing/s5-protected-amendments/amend-b9-qa-review.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-qa-review.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  // 1
  ['e2e/web/STORY-073-large-text.spec.ts', "    let reads = 0;\n    page.on('request',", "    let reads = 0;\n    let reportsTap = false; // set just before the Reports tap: only then may the person's reports (documents) be read\n    page.on('request',"],
  ['e2e/web/STORY-073-large-text.spec.ts', "&& !r.url().includes('/rest/v1/documents') && r.method() === 'GET') reads++;", "&& !(reportsTap && r.url().includes('/rest/v1/documents')) && r.method() === 'GET') reads++;"],
  ['e2e/web/STORY-073-large-text.spec.ts', "    await page.getByTestId('calm-tab-reports').click();", "    reportsTap = true;\n    await page.getByTestId('calm-tab-reports').click();"],
  // 2
  ['e2e/web/STORY-071-activity-reports.spec.ts', "import { CHILD_DOB, addChild, expectNoHorizontalOverflow, must, openMore, seedFamily, signInAs, type Family } from './support/family.ts';", "import { CHILD_DOB, VIEWPORTS, addChild, expectNoHorizontalOverflow, must, openMore, seedFamily, signInAs, type Family } from './support/family.ts';"],
  ['e2e/web/STORY-071-activity-reports.spec.ts', "    await expectNoAxeViolations(page, 'activity with report rows');\n  });\n});", "    await expectNoAxeViolations(page, 'activity with report rows');\n  });\n\n  for (const vp of VIEWPORTS) {\n    test(`STORY-071 AC-3 axe: Activity with a present, a trashed and a purged report row at ${vp.name}: no violation, no sideways scroll, the Deleted chip and the link are both there`, async ({ page }) => {\n      await seedThree();\n      await page.setViewportSize({ width: vp.width, height: vp.height });\n      await signInAs(page, 'owner');\n      await openActivity(page);\n      await expect(page.locator('[data-testid^=\"activity-deleted-\"]')).toHaveCount(2);\n      await expect(page.locator('[data-testid^=\"activity-link-\"]')).toHaveCount(1);\n      await expectNoAxeViolations(page, `activity report rows ${vp.name}`);\n      await expectNoHorizontalOverflow(page, `activity report rows ${vp.name}`);\n    });\n  }\n});"],
  // 3
  ['e2e/web/STORY-025-timeline.spec.ts', "    expect(await page.locator('[data-testid^=\"reports-row-person-\"]').count()).toBeGreaterThan(0);", "    const people = (await page.locator('[data-testid^=\"reports-row-person-\"]').allInnerTexts()).join(' | ');\n    expect(people, 'Everyone: the rows name the owner').toContain(fam.owner.name);\n    expect(people, 'Everyone: the rows name the member').toContain(member.name);"],
];

const texts = new Map(edits.map(([f]) => [f, readFileSync(resolve(root, f), 'utf8')]));
const problems = [];
for (const [f, old] of edits) { const n = texts.get(f).split(old).length - 1; if (n !== 1) problems.push(`${f}: expected the old text exactly once, found ${n} (apply amend-b9-qa-fixes.mjs first?): ${old.slice(0, 70)}`); }
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
// the edits of one file are applied one after the other, each on the text the one before left
for (const [f, old, neu] of edits) texts.set(f, texts.get(f).replace(old, () => neu));
for (const [f, t] of texts) writeFileSync(resolve(root, f), t);
process.stdout.write(`amended ${[...texts.keys()].join(', ')}\n`);
