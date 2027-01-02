// STORY-102 AC5, AC6, AC8, AC9, AC10, AC13, AC18, AC19, AC21 (web): choosing Colours and Mode. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv, setIdentity } from './support/app.ts';
import { WHO, seedFamily, signInAs } from './support/family.ts';
import { SETS, colourVar, stored, useSet } from './support/layout-c.ts';
import { chooseLookSql } from './support/look.ts';
import { openSettings } from './support/disclaimer.ts';

test.beforeEach(async () => { requireEnv(); });

async function openLook(page: Page) {
  await openSettings(page);
  const row = page.getByTestId('settings-look'); const green = page.locator('input[name="palette"][value="green"]');
  await expect(row.or(green).first()).toBeVisible(); // Standard has the choices in Settings itself (STORY-133)
  if (await row.isVisible()) await row.click();
  await expect(green).toBeVisible();
}
const radio = (page: Page, name: 'palette' | 'mode', value: string) => page.locator(`input[name="${name}"][value="${value}"]`);

test('STORY-102 AC5 AC9 a choice applies at once, keeps focus, is stored and survives a reload; choosing back restores (web)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seedFamily(db());
  await signInAs(page, 'owner');
  await openLook(page);
  await radio(page, 'palette', 'wine').check();
  await expect(radio(page, 'palette', 'wine')).toBeFocused();
  await expect(radio(page, 'mode', 'system')).toBeChecked();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[2].accent);
  await radio(page, 'mode', 'dark').check();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[3].accent);
  expect(JSON.parse((await stored(page))!)).toEqual({ palette: 'wine', mode: 'dark' });
  await page.reload();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[3].accent);
  await expect(radio(page, 'palette', 'green')).toBeVisible(); // the reload keeps the address: the look screen, which has no navigation
  await radio(page, 'palette', 'green').check();
  await radio(page, 'mode', 'system').check();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[0].accent);
});

test('STORY-102 AC6 Same as device follows the device while open; Light and Dark ignore it (web)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seedFamily(db());
  await signInAs(page, 'owner');
  await openLook(page);
  expect(await colourVar(page, '--color-accent')).toBe(SETS[0].accent);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => colourVar(page, '--color-accent')).toBe(SETS[1].accent);
  await radio(page, 'mode', 'light').check();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[0].accent);
  await radio(page, 'mode', 'dark').check();
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await colourVar(page, '--color-accent')).toBe(SETS[1].accent);
});

test('STORY-102 AC8 choosing colours or mode makes no request and works offline; a look choice is not saved by it (web)', async ({ page, context }) => {
  await seedFamily(db());
  await signInAs(page, 'owner');
  await openLook(page);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(`${r.method()} ${new URL(r.url()).pathname}`));
  await radio(page, 'palette', 'wine').check();
  await radio(page, 'mode', 'dark').check();
  await context.setOffline(true);
  await radio(page, 'mode', 'light').check();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[2].accent);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.dataset.uiMode)).toBe('standard');
});

test('STORY-102 AC10 AC21 the choice is still there after sign-out, on the sign-in screen, and for another account (web)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seedFamily(db(), ['member']);
  await signInAs(page, 'owner');
  await useSet(page, { palette: 'wine', mode: 'dark' });
  await openSettings(page);
  await page.getByTestId('signout-button').click();
  await expect(page.getByTestId('signin-google')).toBeVisible();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[3].accent);
  // the page already has the stand-in (signInAs installs it once): the second person signs in on the screen that sign-out left
  await setIdentity(WHO.member.identity);
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[3].accent);
  expect(JSON.parse((await stored(page))!)).toEqual({ palette: 'wine', mode: 'dark' });
});

test('STORY-102 AC13 another open tab follows without a reload (web)', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seedFamily(db());
  await signInAs(page, 'owner');
  const other = await context.newPage();
  await other.emulateMedia({ colorScheme: 'light' });
  await other.goto('/');
  await expect(other.getByTestId('home-title')).toBeVisible();
  await openLook(page);
  await radio(page, 'palette', 'wine').check();
  await expect.poll(() => colourVar(other, '--color-accent')).toBe(SETS[2].accent);
});

test('STORY-102 AC18 storage refuses to write: the choice applies for now and the person is told (web)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k: string, v: string) { if (k === 'fhr.appearance') throw new Error('full'); set.call(this, k, v); }; });
  await seedFamily(db());
  await signInAs(page, 'owner');
  await openLook(page);
  await radio(page, 'palette', 'wine').check();
  await expect(page.getByRole('status').filter({ hasText: 'We could not save this choice. It will change back when you close the app.' })).toBeVisible();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[2].accent);
  await page.reload();
  expect(await colourVar(page, '--color-accent')).toBe(SETS[0].accent);
});

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-102 AC19 ${look}: keyboard moves within and between the groups; no axe violation in any set (web)`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard order is checked in Chromium (Safari and Firefox tab differently by platform setting)');
    const f = await seedFamily(db());
    await db().exec(chooseLookSql(f.owner.userId, look));
    await signInAs(page, 'owner');
    await openLook(page);
    await radio(page, 'palette', 'green').focus();
    await page.keyboard.press('ArrowDown');
    await expect(radio(page, 'palette', 'wine')).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(radio(page, 'mode', 'system')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId(look === 'calm' ? 'look-submit' : 'look-choice-standard')).toBeFocused(); // Standard has no Save: the next group follows
    for (const s of SETS) {
      await radio(page, 'palette', s.palette).check();
      await radio(page, 'mode', s.mode).check();
      await expectNoAxeViolations(page, `look screen ${look} ${s.palette} ${s.mode}`);
    }
  });
}
