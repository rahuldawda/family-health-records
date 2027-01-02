// STORY-104 AC3, AC4, AC7, AC9 (web): grouped lists in the browser. Synthetic people only.
import { inCalm } from './support/new-look.ts';
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { SETS, colourVar, expectNothingCut, largeText, useSet } from './support/layout-c.ts';
import { chooseLookSql } from './support/look.ts';

test.beforeEach(async () => { requireEnv(); });

test('STORY-104 AC3 AC4 a Settings row is one 56 px target without underline, in a block with no shadow (web)', async ({ page }) => {
  const f = await seedFamily(db(), ['caregiver']);
  await inCalm(db(), f.owner.userId); // STORY-133: Standard has lines without a block
  await signInAs(page, 'owner');
  await page.goto('/settings');
  const row = page.getByTestId('settings-look');
  await expect(row).toBeVisible();
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  const css = await row.evaluate((e) => {
    let g: Element = e;
    while (g.parentElement && parseFloat(getComputedStyle(g).borderTopLeftRadius) === 0) g = g.parentElement;
    return { line: getComputedStyle(e).textDecorationLine, radius: parseFloat(getComputedStyle(g).borderTopLeftRadius), shadow: getComputedStyle(g).boxShadow, block: getComputedStyle(g).backgroundColor };
  });
  expect(css).toEqual({ line: 'none', radius: 16, shadow: 'none', block: await colourVar(page, '--color-surface-container') });
});

test('STORY-104 AC7 keyboard focus on a row shows a ring of 2 px or more in the accent, inside the group, in each set (web)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only');
  await seedFamily(db(), ['caregiver']);
  await signInAs(page, 'owner');
  await page.goto('/settings');
  for (const s of SETS) {
    await useSet(page, s);
    await page.getByTestId('settings-about').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('settings-about')).toBeFocused();
    const ring = await page.getByTestId('settings-about').evaluate((e) => { const c = getComputedStyle(e); return { width: parseFloat(c.outlineWidth), style: c.outlineStyle, colour: c.outlineColor, offset: parseFloat(c.outlineOffset) }; });
    expect(ring.style).not.toBe('none');
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.offset, 'inset, so no neighbour or corner cuts it').toBeLessThanOrEqual(0);
    expect(ring.colour).toBe(s.primary);
  }
});

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-104 AC9 ${look}: Settings, Family and the emergency card at 200% text on 360 cut nothing off and pass axe in each set (web)`, async ({ page }) => {
    test.setTimeout(240_000);
    const f = await seedFamily(db(), ['caregiver', 'member']);
    await db().exec(chooseLookSql(f.owner.userId, look));
    await signInAs(page, 'owner');
    for (const s of SETS) {
      await useSet(page, s);
      for (const route of ['/settings', '/family', '/emergency']) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();
        await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0);
        await largeText(page);
        await expectNothingCut(page, `${route} ${look} ${s.palette} ${s.mode}`);
        await expectNoAxeViolations(page, `${route} ${look} ${s.palette} ${s.mode}`);
      }
    }
  });
}
