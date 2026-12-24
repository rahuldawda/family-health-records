// STORY-014 (design section 155): on "Check this value", "Yes", "No" and "More" do not move after they have become usable: not with a slow picture, a failing one, or a row that does not fit the picture. Made-up values.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld } from './support/review.ts';
import { ROWS } from '../support/seed-review-data.ts';

test.beforeEach(() => { requireEnv(); });

/** A thin row across the whole page: it is read only zoomed in, so part of it is outside the picture on a phone. */
const rows = ROWS.map((r) => (r.key === 'LDL' ? { ...r, box: [0.02, 0.2, 0.96, 0.012] as typeof r.box } : r));
type Places = { yes: number; no: number; more: number };
const READ = `(() => { const at = (id) => { const e = document.querySelector('[data-testid="' + id + '"]'); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : -1; };
  return { yes: at('review-yes'), no: at('review-no'), more: at('review-more') }; })()`;
/** In the page, before it draws anything: the text size, and the places at the first moment "Yes" is usable. */
const watch = (percent: number) => `
  new MutationObserver(() => {
    const root = document.documentElement;
    if (root && root.style.fontSize !== '${percent}%') root.style.fontSize = '${percent}%';
    const yes = document.querySelector('[data-testid="review-yes"]');
    if (!window.__first && yes && !yes.hasAttribute('aria-disabled')) window.__first = ${READ};
  }).observe(document, { subtree: true, childList: true, attributes: true });`;
const DOWNLOAD = '**/functions/v1/sign-download';

async function stays(page: Page, id: string, label: string) {
  await openValue(page, id);
  await page.waitForFunction(() => (window as unknown as { __first?: unknown }).__first, undefined, { timeout: 20_000 });
  const first = await page.evaluate(() => (window as unknown as { __first: Places }).__first);
  await page.waitForTimeout(1000); // the thing measured: nothing may still be on its way a second later
  const later = (await page.evaluate(READ)) as Places;
  if (JSON.stringify(first) !== JSON.stringify(later)) console.log(`PLACES ${label}: ${JSON.stringify(first)} -> ${JSON.stringify(later)}`);
  expect.soft(later, label).toEqual(first);
}

for (const look of ['standard', 'calm'] as const) for (const width of [320, 360, 768]) for (const percent of [100, 200]) {
  test(`STORY-014 ${look} ${width} at ${percent}%: the answers stand still from the moment they are usable (web)`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: width === 320 ? 640 : width === 360 ? 740 : 1024 });
    const w = await seedReviewWorld(db(), { calm: look === 'calm', rows });
    await page.addInitScript(watch(percent));
    await signInAs(page, 'owner');

    await page.route(DOWNLOAD, async (r) => { await new Promise((done) => setTimeout(done, 1500)); await r.continue(); });
    await stays(page, idOf(w, 'LDL'), 'a slow picture, a row with hidden parts');
    await page.unroute(DOWNLOAD);

    await page.route(DOWNLOAD, (r) => r.fulfill({ status: 429, contentType: 'application/json', body: '{}' }));
    await stays(page, idOf(w, 'LDL'), 'a failing picture');
    await expect(T(page, 'review-crop-failed')).toBeVisible();
    await page.unroute(DOWNLOAD);
  });
}

test('STORY-014 while the picture loads "Bigger" and "Smaller" are there, off (web)', async ({ page }) => {
  const w = await seedReviewWorld(db());
  await signInAs(page, 'owner');
  let release = () => {};
  const gate = new Promise<void>((done) => { release = done; });
  await page.route(DOWNLOAD, async (r) => { await gate; await r.continue(); });
  await page.goto(`/values-to-check/${idOf(w, 'LDL')}`);
  for (const id of ['review-crop-bigger', 'review-crop-smaller', 'review-yes']) await expect(T(page, id), id).toHaveAttribute('aria-disabled', 'true');
  release();
  await expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true');
});
