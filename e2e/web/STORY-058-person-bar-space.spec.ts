// STORY-058: a press that starts before the people have loaded still lands: the person button's room is kept, so the button under it ("Emergency card", STORY-120 AC1) does not move under the pointer. Needs local Supabase. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';

test.beforeEach(async () => { requireEnv(); await seedFamily(db(), ['member']); });

test('STORY-058 "Emergency card" pressed while the people load and released after they arrive has not moved and opens it (web)', async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/rest/v1/profiles*', async (route) => { if (route.request().method() === 'GET') await held; await route.fallback(); });
  await signInAs(page, 'owner');
  const card = page.getByTestId('home-emergency');
  await card.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('whose-button')).toHaveCount(0);
  const before = (await card.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  release();
  await expect(page.getByTestId('whose-button')).toBeVisible();
  expect(await card.boundingBox()).toEqual(before);
  await page.mouse.up();
  await expect(page).toHaveURL(/\/emergency$/);
});
