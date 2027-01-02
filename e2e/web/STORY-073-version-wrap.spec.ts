// STORY-073 AC3, STORY-091 AC7: a policy version is "<label>-<8 hex>", and a hyphen followed by a digit is no break point, so at 200% text the whole of it was one word, split in the middle of the hex
// ("8bec" / "595e"). It may break after the hyphen, and the hex stays on one line. The record is awaited before anything is measured. Synthetic people only.
import { expect, test, type Locator } from '@playwright/test';
import { CONSENT_VERSIONS } from '../../packages/core/src/consent-versions.ts';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { seedTrendsWorld, type World } from './support/trends.ts';
import { pageAnswered } from './support/viewport.ts';

let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });

const hex = CONSENT_VERSIONS.privacy_notice.split('-')[1]!;
/** On how many lines the hex part of the version is drawn (0: not found). */
const linesOfHex = (line: Locator) => line.evaluate((el, part) => {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode as Text; const at = n.data.indexOf(part);
    if (at < 0) continue;
    const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + part.length);
    return new Set([...r.getClientRects()].filter((b) => b.width > 0).map((b) => Math.round(b.top))).size;
  }
  return 0;
}, hex);

for (const look of ['standard', 'calm'] as const) for (const width of [360, 320]) {
  test(`STORY-073 AC3 STORY-091 AC7 at ${width} px and 200% text (${look}): the policy version is not split inside its hex in the policy, and "Your privacy" gives only the date (web)`, async ({ page }) => {
    if (look === 'calm') await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await page.setViewportSize({ width, height: 740 });
    await signInAs(page, 'owner');
    await expect(page.getByTestId('whose-button')).toBeVisible();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    const go = (path: string) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
    await go('/settings/privacy');
    const agreed = page.getByTestId('consent-agreed');
    await expect(agreed).toHaveText(/^You agreed to the privacy policy on \d{1,2} \w{3} \d{4}\.$/);
    await go('/privacy');
    const stated = page.getByText(CONSENT_VERSIONS.privacy_notice);
    await expect(stated).toBeVisible();
    await expect.poll(() => linesOfHex(stated), { message: 'the policy' }).toBe(1);
  });
}
