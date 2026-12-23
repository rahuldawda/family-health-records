#!/usr/bin/env node
// Amendment to PROTECTED STORY-028 tests where the Home summary (S5-B8) meets the "Values to check" card (S5-A11). CHANGED ASSERTIONS: qa-lead, 23 Dec 2026.
// Rule (docs/testing/s5/S5-A11.md "Mount tests", B8 question 8, and the design review of PR #114): the line `summary-waiting-more` UNDER THE LAST SECTION is not drawn while
// the card shows its count (`review-card-count`). It stays: (1) directly under `summary-out-none`, card or no card (design-review finding 1: that line stops "No High or Low
// results to show." from reassuring); (2) when there is no card: the reader may not answer (Viewer, Member on another person), or the counts were never loaded (loading, offline);
// (3) when the card failed to load (`review-card-error`). The count and the way in stay asserted through the card (`review-card-count`, `review-card-check`).
// The card must show what the server holds when Home is shown again: it is now the only statement of the count in this place, so a count kept from before is a failure
// (the reread tests expect the card to be gone once nothing waits).
//
//   node docs/testing/s5-protected-amendments/amend-b8-waiting-more-card.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-waiting-more-card.mjs
//   node ... --root <dir>     apply to another checkout (a scratch copy)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const card = (n) => `await expect(T(page, 'review-card-count')).toHaveText('${n}');`;
const MORE = `await expect(T(page, 'summary-waiting-more'))`;
const ONE = `'1 value is still waiting to be checked.'`;

// file -> [old, new, times it must occur]
const plan = {
  'e2e/web/STORY-028-health-summary.spec.ts': [
    // all waiting, one confirmed: no High or Low, so the line stays under summary-out-none, and the card is there too
    [`  await expect(T(page, 'summary-waiting-more')).toHaveText('2 values are still waiting to be checked.');\n});`,
      `  await expect(T(page, 'summary-out-none')).toBeVisible();\n  ${card('2 values to check')}\n  await expect(T(page, 'summary-waiting-more')).toHaveText('2 values are still waiting to be checked.');\n});`, 1],
    // something is High: the card says the count, the line under the last section is gone
    [`is counted in "1 value is still waiting"', async`, `is counted on the Values to check card', async`, 1],
    [`  ${MORE}.toHaveText(${ONE});\n  expect(await textOf(T(page, 'summary'))).not.toContain('168');`,
      `  ${card('1 value to check')}\n  await expect(T(page, 'review-card-check')).toHaveText('Check them');\n  ${MORE}.toHaveCount(0);\n  expect(await textOf(T(page, 'summary'))).not.toContain('168');`, 1],
    // who may answer sees the card; who may not keeps the line
    [`    expect(await cardIds(page, 'summary-latest')).toEqual(s.latest.map((c) => c.code));\n    await expect(T(page, 'summary-waiting-check')).toHaveCount(0);\n  });\n}`,
      `    expect(await cardIds(page, 'summary-latest')).toEqual(s.latest.map((c) => c.code));\n    await expect(T(page, 'summary-waiting-check')).toHaveCount(0);\n    if (role === 'owner' || role === 'caregiver') {\n      ${card('1 value to check')}\n      ${MORE}.toHaveCount(0);\n    } else {\n      ${MORE}.toHaveText(${ONE});\n      await expect(T(page, 'review-card')).toHaveCount(0);\n    }\n  });\n}\n\ntest('STORY-028 AC-7 when the Values to check card cannot be read, the summary still says that a value waits (web)', async ({ page }) => {\n  w = await seedSummaryWorld(db());\n  await page.route('**/rest/v1/rpc/trends_counts', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : route.fallback()));\n  await open(page, 'owner');\n  await expect(T(page, 'review-card-error')).toBeVisible();\n  ${MORE}.toHaveText(${ONE});\n});`, 1],
  ],
  'e2e/web/STORY-028-calm-home-reread.spec.ts': [
    [`    await expect(T(page, 'summary-card-TG')).toHaveCount(0);\n    ${MORE}.toHaveText(${ONE});`,
      `    await expect(T(page, 'summary-card-TG')).toHaveCount(0);\n    ${card('1 value to check')}\n    ${MORE}.toHaveCount(0);`, 1],
    [`    await expect(T(page, 'summary-value-TG')).toHaveText('168');\n    ${MORE}.toHaveCount(0);`,
      `    await expect(T(page, 'summary-value-TG')).toHaveText('168');\n    ${MORE}.toHaveCount(0);\n    await expect(T(page, 'review-card')).toHaveCount(0);`, 1],
    [`    await expect(T(page, 'summary-deleted-LDL_C')).toHaveCount(0);\n    ${MORE}.toHaveText(${ONE});`,
      `    await expect(T(page, 'summary-deleted-LDL_C')).toHaveCount(0);\n    ${card('1 value to check')}\n    ${MORE}.toHaveCount(0);`, 1],
    [`    await expect(T(page, 'summary-deleted-LDL_C')).toContainText('Source deleted');\n    ${MORE}.toHaveCount(0);`,
      `    await expect(T(page, 'summary-deleted-LDL_C')).toContainText('Source deleted');\n    ${MORE}.toHaveCount(0);\n    await expect(T(page, 'review-card')).toHaveCount(0);`, 1],
  ],
  'e2e/mobile/STORY-028-health-summary.yaml': [
    [`# the values still waiting are said, not shown
- scrollUntilVisible:
    element:
      id: summary-waiting-more
    direction: DOWN
    timeout: 30000
- assertVisible:
    id: summary-waiting-more
    text: "1 value is still waiting to be checked."
`, `# the values still waiting are said on the Values to check card (S5-A11), not shown; the summary does not say it a second time
- scrollUntilVisible:
    element:
      id: review-card-count
    direction: DOWN
    timeout: 30000
- assertVisible:
    id: review-card-count
    text: "1 value to check"
- assertNotVisible:
    id: summary-waiting-more
- scrollUntilVisible:
    element:
      id: review-card-check
    direction: DOWN
    timeout: 30000
`, 1],
  ],
};

const problems = [];
const out = [];
for (const [file, edits] of Object.entries(plan)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to, want] of edits) {
    const n = text.split(from).length - 1;
    if (n !== want) problems.push(`${file}: expected ${want} of ${JSON.stringify(from)}, found ${n}`);
    else text = text.split(from).join(to);
  }
  out.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
