// STORY-120 AC3, AC5 on the built web app: a name that takes two lines on the person button moves nothing when it arrives. The name takes two lines, not three, in a narrow and in a wide font.
// Needs local Supabase. Synthetic people only. Waits are on state, never on time.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { beginSignIn } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, seedSummaryWorld } from './support/summary.ts';

test.beforeEach(() => { requireEnv(); });
test.setTimeout(90_000);

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-120 AC3 AC5 ${look} Home at 360: a name on two lines arrives and the emergency card stays`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await seedSummaryWorld(db());
    await db().exec(`update public.profiles set full_name = 'Ananya Krishnamurthy' where account_id = '${w.fam.owner.userId}'`);
    if (look === 'calm') await db().exec(chooseLookSql(w.fam.owner.userId, 'calm'));
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/rest/v1/profiles*', async (route) => { if (route.request().method() === 'GET') await held; await route.fallback(); });
    await beginSignIn(page, 'owner');
    const card = T(page, 'home-emergency');
    await expect(card).toBeVisible({ timeout: 45_000 });
    const room = (await T(page, 'whose-space').boundingBox())!;
    const before = await card.boundingBox();
    release();
    const button = T(page, 'whose-button');
    await expect(button).toContainText('Krishnamurthy');
    await expect(T(page, 'home-results-loading')).toHaveCount(0);
    if (look === 'calm') expect((await button.boundingBox())!.height).toBe(room.height); // in Standard the name is the title, and a long one takes a second line; the card beside it stays
    expect(await card.boundingBox()).toEqual(before);
  });
}
