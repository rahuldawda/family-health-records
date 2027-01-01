// STORY-011 (contract docs/design/contracts/UPLOAD-LEAVE.md, part A; developer's test): while the note "The report was not saved." shows, the page ends later. That room stays until nobody can see it go, so the page does not move by itself under a finger.
// Synthetic fixture only. Needs the local stack (docs/testing/s5/S5-A6.md).
import { expect, test, type Page } from '@playwright/test';
import { requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { FX, focusedId, fxFolder, seedWorld } from './support/suggestions.ts';
import { startUpload } from './support/upload.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });

/** Where the page stands, and the room at its end that the note asked for. */
const place = (page: Page) => page.evaluate(() => ({
  scroll: Math.round(window.scrollY), button: Math.round(document.querySelector('[data-testid="add-report"]')!.getBoundingClientRect().top),
  room: parseFloat(document.body.style.paddingBottom || '0'), pastTheEnd: document.documentElement.scrollHeight - parseFloat(document.body.style.paddingBottom || '0') - window.innerHeight < Math.floor(window.scrollY),
}));

test('STORY-011 the page stays where it is when the note "The report was not saved." goes, and its added room goes at the next scroll', async ({ page }) => {
  const w = await seedWorld({ calm: false });
  await page.setViewportSize({ width: 360, height: 740 }); await signInAs(page, 'owner'); await expect(page.getByTestId('add-report')).toBeEnabled();
  expect(await startUpload(page, FX(fxFolder('fx22')), w.patientA)).toBe('review');
  await page.getByTestId('upload-cancel').click();
  const note = page.getByTestId('upload-not-saved');
  await expect(note).toBeVisible(); await note.hover(); // the pointer holds the note
  // Home is drawn again after Cancel: its summary stands above the button, so it comes first
  await expect(page.getByTestId('summary-empty')).toBeVisible(); await expect.poll(() => focusedId(page)).toBe('add-report');
  // a page longer than the window, read to its very end: the last part of it is the room of the note
  await page.evaluate(() => { document.body.style.paddingTop = '900px'; window.scrollTo(0, document.documentElement.scrollHeight); });
  await expect.poll(async () => (await place(page)).pastTheEnd, 'the page is scrolled into the added room').toBe(true);
  const before = await place(page); expect(before.room).toBeGreaterThan(0);
  await page.mouse.move(2, 2);
  await expect(note).toHaveCount(0, { timeout: 30_000 }); // it stays 15 seconds
  await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
  expect(await place(page), 'nothing moved when the note went').toEqual(before);
  // one scroll up, past the room: the room is gone and the page stands where the scroll put it
  const up = before.scroll - Math.ceil(before.room) - 40;
  await page.evaluate((y) => window.scrollTo(0, y), up);
  await expect.poll(async () => (await place(page)).room, 'the room goes').toBe(0);
  expect((await place(page)).scroll).toBe(up);
});
