// STORY-109 (web): who runs the app and how to reach them. AC1 (the public Privacy page), AC3 (the delete-account page links to it), AC7 (200% text at 360 px: a long name and address wrap, uncut;
// the link is named for what it does and is at least 48 px high; axe). The build under test carries the made-up contact below (playwright.config.ts, scripts/ci/test-local.sh): an .invalid address only.
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './support/app.ts';
import { pageAnswered } from './support/viewport.ts';

const NAME = process.env.E2E_PRIVACY_CONTACT_NAME ?? '';
const EMAIL = process.env.E2E_PRIVACY_CONTACT_EMAIL ?? '';
const at = (page: Page, id: string) => page.getByTestId(`privacy-contact-${id}`);

test('STORY-109 AC-1 anyone, signed out, finds the name and email on /privacy under "Who runs this app"', async ({ page }) => {
  expect(EMAIL).toMatch(/\.invalid$/);
  await page.goto('/privacy');
  const section = page.locator('#who');
  await expect(section.getByRole('heading', { name: 'Who runs this app' })).toBeVisible();
  await expect(section.getByTestId('privacy-contact-name')).toHaveText(NAME);
  await expect(section.getByTestId('privacy-contact-email')).toHaveText(EMAIL);
  await expect(section.getByRole('link', { name: `Send an email ${NAME}`, exact: true })).toHaveAttribute('href', `mailto:${EMAIL}`);
});

test('STORY-109 AC-3 the delete-account page links to the Privacy page next to "write to the app administrator"', async ({ page }) => {
  await page.goto('/delete-account');
  await expect(at(page, 'email')).toHaveText(EMAIL);
  await expect(page.getByRole('link', { name: `Send an email ${NAME}`, exact: true })).toHaveAttribute('href', `mailto:${EMAIL}`);
  await page.getByTestId('delete-privacy-link').click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(at(page, 'email')).toHaveText(EMAIL);
});

for (const [path, width] of [['/privacy', 360], ['/privacy', 320], ['/delete-account', 320]] as const) {
  test(`STORY-109 AC-7 on ${path} at ${width} px and 200% text the name and address wrap without being cut, and the link is big enough`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(path);
    await expect(at(page, 'email')).toBeVisible();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    await at(page, 'write').scrollIntoViewIfNeeded();
    for (const id of ['name', 'email', 'write']) {
      const box = (await at(page, id).boundingBox())!;
      expect(box.x, `${id} starts inside the page`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${id} ends inside the page`).toBeLessThanOrEqual(width);
      // words inside a line have no width of their own to compare (clientWidth is 0 for them, and Firefox still gives them a scrollWidth): the paragraph around them is measured
      expect(await at(page, id).evaluate((el) => { const box = getComputedStyle(el).display === 'inline' ? el.closest('p')! : el; return box.scrollWidth - box.clientWidth; }), `${id} is not cut`).toBeLessThanOrEqual(1);
    }
    expect((await at(page, 'write').boundingBox())!.height).toBeGreaterThanOrEqual(48);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, `privacy contact on ${path} at ${width} px and 200%`);
  });
}
