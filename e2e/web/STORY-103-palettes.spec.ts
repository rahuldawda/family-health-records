// STORY-103 AC5, AC7, AC8, AC10 (web): the four colour sets as the browser computes them. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { ALL_SETS, SETS, colourVar, useSet } from './support/layout-c.ts';
import { chooseLookSql } from './support/look.ts';
import { seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); });
const ROUTES = ['/', '/settings', '/family', '/emergency', '/trends'];

test('STORY-103 AC5 each saved set gives its own surface, text and accent colours (web)', async ({ page }) => {
  await page.goto('/');
  for (const s of ALL_SETS) {
    await useSet(page, s);
    expect([await colourVar(page, '--color-surface'), await colourVar(page, '--color-on-surface'), await colourVar(page, '--color-primary'), await colourVar(page, '--color-accent')], `${s.palette} ${s.mode}`).toEqual([s.surface, s.onSurface, s.primary, s.accent]);
  }
});

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-103 AC7 ${look}: the signed-in routes have no axe violation in any set (web)`, async ({ page }) => {
    test.setTimeout(240_000);
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    for (const s of SETS) {
      await useSet(page, s);
      for (const route of ROUTES) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();
        await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0);
        expect(await colourVar(page, '--color-surface')).toBe(s.surface);
        await expectNoAxeViolations(page, `${route} ${look} ${s.palette} ${s.mode}`);
      }
    }
  });
}

test('STORY-103 AC7 the signed-out screen has no axe violation in any set (web)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('signin-google')).toBeVisible();
  for (const s of SETS) { await useSet(page, s); await expectNoAxeViolations(page, `sign-in ${s.palette} ${s.mode}`); }
});

test('STORY-103 AC8 STORY-132 the two fonts of the app from our own origin, only weights 400 and 500, tabular lab values, and no font host (web)', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  await seedTrendsWorld(db());
  await signInAs(page, 'owner');
  const weights = new Set<string>();
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0);
    for (const w of await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())).map((e) => getComputedStyle(e).fontWeight))) weights.add(w);
  }
  expect([...weights].filter((w) => !['400', '500'].includes(w))).toEqual([]);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontFamily.replaceAll('"', ''))).toBe('Instrument Sans, system-ui, sans-serif');
  await page.goto('/trends');
  await expect(page.getByTestId('trends-row-latest-LDL_C')).toBeVisible();
  expect(await page.getByTestId('trends-row-latest-LDL_C').evaluate((e) => getComputedStyle(e).fontVariantNumeric)).toContain('tabular-nums');
  const fonts = [...new Set(urls.filter((u) => /\.(woff2?|ttf|otf)(\?|$)|fonts\.(googleapis|gstatic)\.com/i.test(u)))];
  expect(fonts.length, 'the text font and the display font').toBe(2);
  expect(fonts.filter((u) => new URL(u).origin !== new URL(page.url()).origin)).toEqual([]);
});

test('STORY-103 AC10 printing with a wine, dark choice is black on white (web)', async ({ page }) => {
  await seedTrendsWorld(db());
  await signInAs(page, 'owner');
  await useSet(page, { palette: 'wine', mode: 'dark' });
  await page.emulateMedia({ media: 'print' });
  const c = await page.evaluate(() => {
    const h = getComputedStyle(document.querySelector('h1')!).color;
    const b = getComputedStyle(document.body).backgroundColor;
    return { text: h, page: b === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.documentElement).backgroundColor : b };
  });
  expect(c.text).toBe('rgb(0, 0, 0)');
  expect(['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)']).toContain(c.page);
});
