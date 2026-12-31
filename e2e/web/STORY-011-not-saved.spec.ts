// STORY-011 (contract docs/design/contracts/UPLOAD-LEAVE.md, part A): Cancel on "Check before saving" ends at once and the page says "The report was not saved.", clear of the bottom bar at normal and large text, in both looks.
// Synthetic fixture only. Needs the local stack (docs/testing/s5/S5-A6.md).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { FX, fxFolder, focusedId, rows, seedWorld, word } from './support/suggestions.ts';
import { startUpload } from './support/upload.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });

/** The note is whole in the window and does not touch the pinned bar; `bar` is null where the tabs are rows in the page or a rail. */
async function clearOfTheBar(page: Page, label: string): Promise<{ covers: boolean }> {
  const at = await page.evaluate(() => {
    const note = document.querySelector('[data-testid="upload-not-saved"]')!.getBoundingClientRect();
    const nav = document.querySelector('.appnav, .calm-tabs')!; const b = nav.getBoundingClientRect();
    const pinned = getComputedStyle(nav).position === 'fixed' && b.width > window.innerWidth - 2;
    const add = document.querySelector('[data-testid="add-report"]')!.getBoundingClientRect();
    return { covers: note.top < add.bottom && note.bottom > add.top && note.left < add.right && note.right > add.left, left: note.left, right: note.right, top: note.top, bottom: note.bottom, bar: pinned ? b.top : null, w: window.innerWidth, h: window.innerHeight, scroll: document.documentElement.scrollWidth };
  });
  expect(at.left, label).toBeGreaterThanOrEqual(0); expect(at.right, label).toBeLessThanOrEqual(at.w); expect(at.top, label).toBeGreaterThanOrEqual(0);
  expect(at.bottom, `${label}: above the bar`).toBeLessThanOrEqual(at.bar ?? at.h); expect(at.scroll, `${label}: no sideways scroll`).toBeLessThanOrEqual(at.w + 1);
  return at;
}

for (const calm of [false, true]) {
  const look = calm ? 'Calm' : 'Standard';
  test(`STORY-011 ${look}: Cancel on the check screen says that the report was not saved, and "Add a report" ends the note`, async ({ page }) => {
    const w = await seedWorld({ calm });
    await page.setViewportSize({ width: 360, height: 740 }); await signInAs(page, 'owner'); await expect(page.getByTestId('add-report')).toBeEnabled();
    expect(await startUpload(page, FX(fxFolder('fx22')), w.patientA)).toBe('review');
    await page.getByTestId('upload-cancel').click();
    const note = page.getByTestId('upload-not-saved');
    await expect(note).toHaveText(word('upload.notSaved')); await expect(note).toHaveAttribute('role', 'status'); await expect(note.getByRole('button')).toHaveCount(0);
    await expect.poll(() => focusedId(page)).toBe('add-report');
    await note.hover(); // the pointer holds the note while the sizes are measured
    // the worst place for "Add a report": just above the bar, where the note would cover it, and then something arrives on the page, as results do (the space goes on the body, which no screen draws)
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      const top = document.querySelector('.appnav, .calm-tabs')!.getBoundingClientRect().top; const add = document.querySelector('[data-testid="add-report"]')!.getBoundingClientRect().bottom;
      document.body.style.paddingTop = `${Math.max(0, Math.floor(top - 4 - add))}px`; document.body.append(document.createElement('div'));
    });
    await expect.poll(async () => (await clearOfTheBar(page, '360')).covers, '"Add a report", which has the focus, is not under the note').toBe(false);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => v.id)).toEqual([]);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    for (const [width, height] of [[320, 640], [700, 900], [1280, 800]] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(async () => (await clearOfTheBar(page, `200 percent at ${width}`)).covers, `200 percent at ${width}: "Add a report" is not under the note`).toBe(false);
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; }); await page.setViewportSize({ width: 360, height: 740 });
    await page.getByTestId('add-report').click({ timeout: 5_000 }); await expect(page.getByTestId('upload-dialog')).toBeVisible();
    await expect(note).toHaveCount(0);
    expect(await rows(), 'nothing was saved').toEqual([]);
  });
}
