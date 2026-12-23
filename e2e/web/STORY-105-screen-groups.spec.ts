// STORY-105 AC1, AC2, AC6 (web): the grouped screens at 200% text. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { seedActivity, seedFamily, signInAs } from './support/family.ts';
import { SETS, expectNothingCut, largeText, useSet } from './support/layout-c.ts';
import { chooseLookSql } from './support/look.ts';

test.beforeEach(async () => { requireEnv(); });
const ROUTES = ['/settings', '/more', '/family', '/family/roles', '/family/invites', '/family/requests', '/activity'];

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-105 AC6 ${look}: every grouped screen at 200% text on 360 cuts nothing off and passes axe in each set (web)`, async ({ page }) => {
    test.setTimeout(420_000);
    const f = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
    await seedActivity(db(), f, 5);
    await db().exec(chooseLookSql(f.owner.userId, look));
    await signInAs(page, 'owner');
    for (const s of SETS) {
      await useSet(page, s);
      for (const route of ROUTES) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();
        expect(new URL(page.url()).pathname, 'the route exists and does not send the Owner elsewhere').toBe(route);
        await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0);
        await largeText(page);
        await expectNothingCut(page, `${route} ${look} ${s.palette} ${s.mode}`);
        await expectNoAxeViolations(page, `${route} ${look} ${s.palette} ${s.mode}`);
      }
    }
  });
}
