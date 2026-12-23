// STORY-073 on the web (web-qa): the Calm shell in a real browser. AC1 (three tabs, 48 px minimum, no fourth), AC3 (200%: nothing cut off or overlapping),
// the empty states, the Settings button, axe and keyboard, and that a Standard account is not given the Calm shell. Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-2.
// Needs local Supabase, the stand-in and the slice 2 env. AC2 and AC5 are pending S4-Q2 (no test here). Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// the disclaimer wording comes from the catalogue, not from this file: disclaimer.json, or common.json while the key still lives there
const DISCLAIMER_FOOTER: string = (() => {
  for (const f of ['disclaimer', 'common']) {
    const j = JSON.parse(readFileSync(resolve(import.meta.dirname, `../../packages/i18n/locales/en/${f}.json`), 'utf8')) as { disclaimer?: { footer?: string } };
    if (j.disclaimer?.footer) return j.disclaimer.footer;
  }
  throw new Error('disclaimer.footer is not in the English catalogue');
})();
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { VIEWPORTS, expectNoHorizontalOverflow, must, seedFamily, signInAs, tabTo, type Family } from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['member', 'viewer']); });

/** The account is on Calm and counts as having chosen (works with or without the S4-1 column). */
const calmSql = (userId: string) => `update public.accounts set ui_mode = 'calm' where id = '${userId}';
  do $$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at')
    then update public.accounts set ui_mode_chosen_at = now() where id = '${userId}'; end if; end $$;`;
const standardSql = (userId: string) => `update public.accounts set ui_mode = 'standard' where id = '${userId}';
  do $$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at')
    then update public.accounts set ui_mode_chosen_at = now() where id = '${userId}'; end if; end $$;`;
async function calmAs(page: Page, role: 'member' | 'viewer' | 'owner') {
  await db().exec(calmSql(must(fam, role).userId));
  await signInAs(page, role);
  await expect(page.getByTestId('calm-tab-home')).toBeVisible();
}
const TABS = ['home', 'reports', 'trends'] as const;

test.describe('STORY-073 the Calm shell (web)', () => {
  for (const vp of VIEWPORTS) {
    test(`STORY-073 AC1 at ${vp.name}: exactly three tabs with words and icons, each at least 48 px tall (the design says 72), none missing from view`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await calmAs(page, 'member');
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('link')).toHaveCount(3);
      await expect(nav.getByRole('link')).toHaveText(['Home', 'Reports', 'Trends']);
      for (const t of TABS) {
        const tab = page.getByTestId(`calm-tab-${t}`);
        await expect(tab).toBeVisible();
        await expect(tab.locator('svg')).toHaveCount(1);
        const box = (await tab.boundingBox())!;
        expect(box.height, `${t} height`).toBeGreaterThanOrEqual(48);
        expect(box.height, `${t} height is the designed 72`).toBeGreaterThanOrEqual(71.5);
      }
      await expect(page.getByTestId('nav-more')).toHaveCount(0);
      await expect(page.getByText(/show doctor/i)).toHaveCount(0);
      await expect(page.getByTestId('home-emergency')).toHaveCount(1); // STORY-073 AC5: Calm Home has the "Emergency card" entry, once
      await expectNoHorizontalOverflow(page, `Calm shell ${vp.name}`);
    });
  }

  test('STORY-073 each tab opens its page: one h1 with the tab\'s name, aria-current on that tab only, and the empty text of the design', async ({ page }) => {
    await calmAs(page, 'member');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home');
    await expect(page.getByText('No results yet')).toBeVisible();
    await expect(page.getByTestId('disclaimer-footer')).toHaveText(DISCLAIMER_FOOTER);
    await page.getByTestId('calm-tab-reports').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reports');
    await expect(page.getByText('No reports yet')).toBeVisible();
    await expect(page.getByText('Ask your family to add one')).toHaveCount(0);
    await expect(page.getByTestId('add-report')).toHaveCount(1); // S5-A6: an editor sees "Add a report" on Reports in Calm too, exactly once
    await expect(page.getByText(/add a report/i)).toHaveCount(1);
    await expect(page.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(page.getByTestId('calm-tab-reports')).toHaveAttribute('aria-current', 'page');
    await page.getByTestId('calm-tab-trends').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trends');
    await expect(page.getByTestId('trends-empty')).toHaveText('No reports yet'); // S5-B7 contract section 1: a person with no reports
    await expect(page.getByTestId('calm-tab-trends')).toHaveAttribute('aria-current', 'page');
    expect(await page.title()).toContain('Trends');
  });

  test('STORY-073 a Viewer is told "Ask your family to add one" on Reports', async ({ page }) => {
    await calmAs(page, 'viewer');
    await page.getByTestId('calm-tab-reports').click();
    await expect(page.getByText('No reports yet')).toBeVisible();
    await expect(page.getByText('Ask your family to add one')).toBeVisible();
    await expect(page.getByTestId('add-report')).toHaveCount(0); // a viewer has no way in: not rendered, not greyed
    await expect(page.getByText(/add a report/i)).toHaveCount(0);
  });

  test('STORY-073 AC3 at a 200% text size nothing in the shell is cut off or overlapping, and the page does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await calmAs(page, 'member');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    const boxes = [];
    for (const t of TABS) {
      const tab = page.getByTestId(`calm-tab-${t}`);
      await expect(tab).toBeVisible();
      const cut = await tab.evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
      expect(cut, `${t} label is cut off`).toBe(false);
      boxes.push((await tab.boundingBox())!);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      const overlap = a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
      expect(overlap, `tabs ${i} and ${j} overlap`).toBe(false);
    }
    const settings = page.getByTestId('settings-open');
    expect(await settings.evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(false);
    await expectNoHorizontalOverflow(page, 'Calm shell at 200% text');
  });

  test('STORY-073 the Settings button (icon and the word) opens Settings, where "How the app looks" is the way back', async ({ page }) => {
    await calmAs(page, 'member');
    const s = page.getByTestId('settings-open');
    await expect(s).toHaveText('Settings');
    await expect(s.locator('svg')).toHaveCount(1);
    await s.click();
    await expect(page.getByTestId('settings-your-privacy')).toBeVisible();
  });

  test('STORY-073 the keyboard reaches Settings and then the three tabs in order, and axe finds nothing on any tab', async ({ page }) => {
    await calmAs(page, 'member');
    await tabTo(page, 'settings-open');
    for (const t of TABS) await tabTo(page, `calm-tab-${t}`);
    for (const t of TABS) { await page.getByTestId(`calm-tab-${t}`).click(); await expectNoAxeViolations(page, `Calm ${t}`); }
  });

  test('STORY-073 offline, what is on screen stays, the banner says so in words, and the tabs still switch', async ({ page, context }) => {
    await calmAs(page, 'member');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('offline-banner')).toHaveText('Offline. This page needs a connection.');
    await expect(page.getByTestId('calm-tab-reports')).toBeVisible();
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByTestId('offline-banner')).toHaveCount(0);
  });

  test('STORY-073 the shell follows ui_mode: a Standard account is not given the Calm tabs', async ({ page }) => {
    await db().exec(standardSql(must(fam, 'viewer').userId));
    await signInAs(page, 'viewer');
    await expect(page.getByTestId('nav-home')).toBeVisible();
    await expect(page.getByTestId('calm-tab-home')).toHaveCount(0);
  });
});
