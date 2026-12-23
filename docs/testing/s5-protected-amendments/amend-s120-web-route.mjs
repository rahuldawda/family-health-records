#!/usr/bin/env node
// Amendment for STORY-120 AC2, the web half (web-qa; qa-lead approves). Standard Home on the web has no "Settings" and no "Sign out": the route is More, then Settings, and
// "Sign out" is on Settings. Calm keeps "Settings" in its top bar, so no Calm test changes. Goes with the PR that builds STORY-120; it fails without that code.
// The Android flows and both STORY-093.home-slots tests are in amend-s120-home-order.mjs, not here.
//
//   node docs/testing/s5-protected-amendments/amend-s120-web-route.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s120-web-route.mjs [--root <dir>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const NEW_FILE = 'e2e/web/support/settings.ts';
const NEW_TEXT = `// STORY-120 AC2: Standard Home has no "Settings": it is More (in the navigation), then Settings. Calm keeps "Settings" in its top bar and does not use these.
import type { Page } from '@playwright/test';
import { tabTo } from './family.ts';

export async function openSettingsByMore(page: Page): Promise<void> {
  await page.getByTestId('nav-more').click();
  await page.getByTestId('more-settings').click();
}
/** The same route with Tab and Enter only. */
export async function tabToSettingsByMore(page: Page): Promise<void> {
  await tabTo(page, 'nav-more');
  await page.keyboard.press('Enter');
  await tabTo(page, 'more-settings');
  await page.keyboard.press('Enter');
}
`;

const APP_IMPORT = "import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';\n";
const CLICK_SETTINGS = "  await page.getByTestId('settings-open').click();\n";
const TAB_SETTINGS = "    await tabTo(page, 'settings-open');\n    await page.keyboard.press('Enter');\n";

// [file, old, new, times the old text must be there]
const edits = [
  ['e2e/web/support/export-world.ts', "from './family.ts';\n", "from './family.ts';\nimport { openSettingsByMore } from './settings.ts';\n", 1],
  ['e2e/web/support/export-world.ts', CLICK_SETTINGS, '  await openSettingsByMore(page);\n', 1],

  ['e2e/web/STORY-085-google-signin.spec.ts', "from './support/app.ts';\n", "from './support/app.ts';\nimport { openSettingsByMore } from './support/settings.ts';\n", 1],
  ['e2e/web/STORY-085-google-signin.spec.ts', "    await page.getByTestId('signout-button').click();\n", "    await openSettingsByMore(page);\n    await page.getByTestId('signout-button').click();\n", 2],
  // AC5: Back now lands on /more, where "no Home title" is true even for a signed-in app; the navigation must be absent too.
  ['e2e/web/STORY-085-google-signin.spec.ts',
    "    await page.goBack();\n    await expect(page.getByTestId('signin-google')).toBeVisible();\n    await expect(page.getByTestId('home-title')).toHaveCount(0);\n    await page.reload();\n    await expect(page.getByTestId('signin-google')).toBeVisible();\n",
    "    await page.goBack();\n    await expect(page.getByTestId('signin-google')).toBeVisible();\n    await expect(page.getByTestId('home-title')).toHaveCount(0);\n    await expect(page.getByTestId('nav-more')).toHaveCount(0);\n    await page.reload();\n    await expect(page.getByTestId('signin-google')).toBeVisible();\n    await expect(page.getByTestId('nav-more')).toHaveCount(0);\n", 1],

  ['e2e/web/STORY-087-owner-export.spec.ts', APP_IMPORT, `${APP_IMPORT}import { tabToSettingsByMore } from './support/settings.ts';\n`, 1],
  ['e2e/web/STORY-087-owner-export.spec.ts', TAB_SETTINGS, '    await tabToSettingsByMore(page);\n', 1],

  ['e2e/web/STORY-088-delete-account.spec.ts', APP_IMPORT, `${APP_IMPORT}import { openSettingsByMore, tabToSettingsByMore } from './support/settings.ts';\n`, 1],
  ['e2e/web/STORY-088-delete-account.spec.ts', CLICK_SETTINGS, '  await openSettingsByMore(page);\n', 1],
  ['e2e/web/STORY-088-delete-account.spec.ts', TAB_SETTINGS, '    await tabToSettingsByMore(page);\n', 1],
  // Standard Home has no "Settings" any more, so its absence alone would prove nothing there: the navigation must be absent too.
  ['e2e/web/STORY-088-delete-account.spec.ts', "    await expect(page.getByTestId('settings-open')).toHaveCount(0);\n", "    await expect(page.getByTestId('settings-open')).toHaveCount(0);\n    await expect(page.getByTestId('nav-more')).toHaveCount(0);\n", 1],

  // Only the second "Settings" press is in Standard; the first is in Calm and stays.
  ['e2e/web/STORY-072-calm-mode-setup.spec.ts', "from './support/look.ts';\n", "from './support/look.ts';\nimport { openSettingsByMore } from './support/settings.ts';\n", 1],
  ['e2e/web/STORY-072-calm-mode-setup.spec.ts', "    // and back\n    await page.getByTestId('settings-open').click();\n", "    // and back\n    await openSettingsByMore(page);\n", 1],

  // A click on a button that is not there waits until the test times out, so the old .catch() route would never be reached.
  ['e2e/web/STORY-090-disclaimer-onboarding.spec.ts', "  await page.getByTestId('signout-button').click().catch(async () => { await openSettings(page); await page.getByTestId('signout-button').click(); });\n", "  await openSettings(page);\n  await page.getByTestId('signout-button').click();\n", 1],

  ['e2e/web/STORY-058-person-bar-space.spec.ts', "the person button's room is kept, so Settings does not move under the pointer.", "the person button's room is kept, so the button under it (\"Emergency card\", STORY-120 AC1) does not move under the pointer.", 1],
  ['e2e/web/STORY-058-person-bar-space.spec.ts', "test('STORY-058 Settings pressed while the people load and released after they arrive opens Settings (web)'", "test('STORY-058 \"Emergency card\" pressed while the people load and released after they arrive has not moved and opens it (web)'", 1],
  ['e2e/web/STORY-058-person-bar-space.spec.ts',
    "  const settings = page.getByTestId('settings-open');\n  await settings.scrollIntoViewIfNeeded();\n  await expect(page.getByTestId('whose-button')).toHaveCount(0);\n  const before = (await settings.boundingBox())!;\n",
    "  const card = page.getByTestId('home-emergency');\n  await card.scrollIntoViewIfNeeded();\n  await expect(page.getByTestId('whose-button')).toHaveCount(0);\n  const before = (await card.boundingBox())!;\n", 1],
  // No result is waited for while the press lasts: results may be held until the pointer is lifted (STORY-120 AC8), and they stand below this button.
  ['e2e/web/STORY-058-person-bar-space.spec.ts',
    "  // \"Add a report\" stands above Settings and arrives with its own answer: its room is kept too\n  await expect(page.getByTestId('add-report')).toBeVisible();\n  await page.mouse.up();\n  await expect(page).toHaveURL(/\\/settings$/);\n",
    "  expect(await card.boundingBox()).toEqual(before);\n  await page.mouse.up();\n  await expect(page).toHaveURL(/\\/emergency$/);\n", 1],
];

const texts = new Map();
let bad = false;
if (existsSync(resolve(root, NEW_FILE))) { process.stderr.write(`${NEW_FILE} is already there\n`); bad = true; }
for (const [file, from, to, times] of edits) {
  const src = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = src.split(from).length - 1;
  if (n !== times) { process.stderr.write(`${file}: expected the old text ${times} time(s), found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
  texts.set(file, src.split(from).join(to));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found the expected number of times in ${texts.size} files\n`); process.exit(0); }
writeFileSync(resolve(root, NEW_FILE), NEW_TEXT);
for (const [file, src] of texts) { writeFileSync(resolve(root, file), src); process.stdout.write(`amended ${file}\n`); }
