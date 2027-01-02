#!/usr/bin/env node
// Amendment for the laptop layout, step 1 (react-engineer; branch feat/laptop-sizes; STORY-128; the owner approved the layout on 1 Jan 2027).
// From 768 px the Standard sidebar lists Family and Activity, and Settings is in the account; "More" is only on a phone. Nothing is removed or skipped.
//   - e2e/web/support/family, openMore: the way to Family and Activity is the sidebar's own row when it is there, else More as before. No assertion changes.
//   - e2e/web/support/disclaimer, openSettings: the same for Settings (the account, then Settings). No assertion changes.
//   - e2e/web/STORY-073-standard-tab-bar: the words and the least height at 768 and 1280 px become the sidebar's. The qa-lead reviews this one. 320 and 360 px stay.
//
//   node docs/testing/s5-protected-amendments/amend-128-laptop-sizes.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-128-laptop-sizes.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['e2e/web/support/family.ts', [
    [
      "  const row = page.getByTestId(`more-${item}`);\n",
      "  const row = page.getByTestId(`more-${item}`);\n"
        + "  const side = page.getByTestId(`nav-${item}`); // STORY-128: from 768 px the sidebar lists it itself\n"
        + "  await expect(side.or(row).or(page.getByTestId('nav-more')).first()).toBeVisible();\n"
        + "  if (await side.isVisible()) { await side.click(); return; }\n",
      1,
    ],
  ]],
  ['e2e/web/support/disclaimer.ts', [
    [
      "  await page.getByTestId('nav-more').click();\n  await page.getByTestId('more-settings').click();\n",
      "  const account = page.getByTestId('account-open'); // STORY-128: from 768 px Settings is in the account at the end of the sidebar\n"
        + "  await expect(account.or(page.getByTestId('nav-more')).first()).toBeVisible();\n"
        + "  if (await account.isVisible()) { await account.click(); await page.getByTestId('account-settings').click(); return; }\n"
        + "  await page.getByTestId('nav-more').click();\n  await page.getByTestId('more-settings').click();\n",
      1,
    ],
  ]],
  ['e2e/web/STORY-073-standard-tab-bar.spec.ts', [
    [
      "toEqual(['Home', 'Reports', 'Trends', 'More']);",
      "toEqual(width < 768 ? ['Home', 'Reports', 'Trends', 'More'] : ['Home', 'Reports', 'Trends', 'Family', 'Activity']); // STORY-128: the sidebar",
      1,
    ],
    ['toBeGreaterThanOrEqual(56);', 'toBeGreaterThanOrEqual(width < 768 ? 56 : 36);', 1],
  ]],
];

// every file is checked before the first one is written
const results = PLAN.map(([file, changes]) => {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  if (changes.every(([, next]) => text.includes(next))) return [file, path, null];
  for (const [old, next, times] of changes) {
    const found = text.split(old).length - 1;
    if (found !== times) { process.stderr.write(`${file}: expected ${JSON.stringify(old)} ${times} times, found it ${found} times; nothing written\n`); process.exit(1); }
    text = text.split(old).join(next);
  }
  return [file, path, text];
});
for (const [file, path, text] of results) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
