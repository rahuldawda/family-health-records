#!/usr/bin/env node
// Amendment to two web tests for #114 (qa-lead, 23 Dec 2026), written against prep/b8-on-a11 be1916ff.
//  1. STORY-028 AC-7 (PROTECTED): the waiting panel carries "Check them" for someone who may answer once S5-A11 is in (contracts/S5-B8.md, "Values waiting, none checked"). The old
//     `toHaveCount(0) // not before S5-A11` is out of date. The member and viewer tests still assert that they get no button.
//  2. STORY-028 AC-7 (PROTECTED), "the card cannot be read": the summary and the card send the same `rpc/trends_counts` request, so failing every one of them also fails the summary and the test could
//     not pass. It now fails both, sees both error states, lets the request through and retries the summary only: the card stays failed and the summary must still say that a value waits.
//  3. STORY-073 tab bar: waits for Home to have finished growing before it scrolls to the end. A wait only; no assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-b8-home-summary-tests.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-home-summary-tests.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? resolve(argv[at + 1]) : resolve(import.meta.dirname, '../../..');

const files = {
  'e2e/web/STORY-028-health-summary.spec.ts': [
    [
      "  await expect(T(page, 'summary-waiting-check')).toHaveCount(0); // not before S5-A11\n",
      "  await expect(T(page, 'summary-waiting-check')).toHaveText('Check them');\n",
    ],
    [
      "  await page.route('**/rest/v1/rpc/trends_counts', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : route.fallback()));\n  await open(page, 'owner');\n  await expect(T(page, 'review-card-error')).toBeVisible();\n",
      "  // the summary and the card send the same request: fail it for both, then let the summary alone read again\n  let fail = true;\n  await page.route('**/rest/v1/rpc/trends_counts', (route) => (fail && route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : route.fallback()));\n  await beginSignIn(page, 'owner');\n  await expect(T(page, 'home-title')).toBeVisible();\n  await expectSummaryState(page, 'error');\n  await expect(T(page, 'review-card-error')).toBeVisible();\n  fail = false;\n  await T(page, 'summary-retry').click();\n  await expectSummaryState(page, 'content');\n  await expect(T(page, 'review-card-error')).toBeVisible();\n",
    ],
  ],
  'e2e/web/STORY-073-standard-tab-bar.spec.ts': [
    [
      "  for (const width of WIDTHS) {\n",
      "  // the summary and \"Add a report\" arrive with later reads and make the page longer: wait for them before scrolling to its end\n  await expect(page.getByTestId('summary-loading')).toHaveCount(0);\n  await expect(page.getByTestId('add-report')).toBeVisible();\n  for (const width of WIDTHS) {\n",
    ],
  ],
};

const problems = [];
const results = [];
for (const [file, edits] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n');
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) problems.push(`${file}: expected the old text exactly once, found ${n}: ${JSON.stringify(from.slice(0, 80))}`);
    else text = text.replace(from, () => to);
  }
  results.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of results) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
