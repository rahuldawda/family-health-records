// STORY-001 and STORY-011: axe on the parts of "Add a report" that had no case: who the report is for, "Check before saving", and its two sheets (type, person), in both looks, at 360 px and at 200 percent text.
// Synthetic fixture only. Needs the local stack (docs/testing/s5/S5-A6.md).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { FX, fxFolder, seedWorld } from './support/suggestions.ts';
import { pageAnswered } from './support/viewport.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });

/** axe finds nothing and the page does not scroll sideways, at normal and at double text size. */
async function clean(page: Page, what: string): Promise<void> {
  for (const size of ['', '200%']) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size); await pageAnswered(page);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), `${what} ${size}`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${what} ${size}: no sideways scroll`).toBeLessThanOrEqual(1);
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
}

for (const calm of [false, true]) {
  test(`STORY-001 STORY-011 ${calm ? 'Calm' : 'Standard'}: axe finds nothing on "who is it for", the check screen and its two sheets`, async ({ page }) => {
    const w = await seedWorld({ calm });
    await page.setViewportSize({ width: 360, height: 740 }); await signInAs(page, 'owner');
    await expect(page.getByTestId('add-report')).toBeEnabled(); await page.getByTestId('add-report').click();
    await page.getByTestId('upload-file-input').setInputFiles(FX(fxFolder('fx22')));
    await expect(page.getByTestId('upload-person-screen')).toBeVisible(); await clean(page, 'who');
    await page.getByTestId(`upload-person-${w.patientA}`).check(); await clean(page, 'who, chosen'); await page.getByTestId('upload-continue').click();
    await expect(page.getByTestId('upload-save')).toBeVisible({ timeout: 40_000 }); await clean(page, 'check');
    await page.getByTestId('upload-person-change').click(); await expect(page.getByTestId('upload-person-sheet')).toBeVisible(); await clean(page, 'person sheet');
    await page.getByTestId('upload-people-close').click(); await expect(page.getByTestId('upload-person-sheet')).toHaveCount(0);
    // Calm asks for the type on the page itself
    if (calm) return;
    await page.getByTestId('upload-type-change').click(); await expect(page.getByTestId('upload-type-sheet')).toBeVisible(); await clean(page, 'type sheet');
  });
}
