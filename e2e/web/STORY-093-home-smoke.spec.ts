// Playwright smoke for the walking-skeleton home screen (route "/"), in English and in the pseudo-locale en-XA.
// baseURL comes from playwright.config.ts (the built web app). Projects: Chromium, Firefox, WebKit.
// Owner: web-qa. Stable test id on the screen: home-title. The "2 pages" test box of slice 1 is gone from the web (amend-093-no-test-box.mjs).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Amended 19 Dec 2026 for slice 2 sign-in (Q1 = A, qa-lead and team lead): from slice 2 a signed-out visitor sees the sign-in screen at "/".
// Every test below therefore first signs in as a seeded member through the stand-in provider (OD-019); the assertions are unchanged and still
// run against the Home content, which keeps home-title and home-pages until the real Home arrives. Needs local Supabase, the stand-in and the
// slice 2 env (SLICE2_ACCEPTANCE.md section 7).
import { freshFamily, joinThroughFlow } from '../support/flow.ts';
import { db, installStandIn, requireEnv, setIdentity } from './support/app.ts';

test.beforeAll(async () => { requireEnv(); await freshFamily(db()); await joinThroughFlow(db(), 'sister'); });
test.beforeEach(async ({ page }) => {
  await setIdentity('sister');
  await installStandIn(page);
  await page.goto('/');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
});

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const VIEWPORTS = [
  { name: '360', width: 360, height: 740 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
];

for (const locale of ['en-US', 'en-IN']) {
  test.describe(`STORY-093 home screen in ${locale}`, () => {
    test.use({ locale });

    test(`STORY-093 ${locale} shows the app name as the page heading`, async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family Health Records');
      await expect(page.getByTestId('home-title')).toHaveText('Family Health Records');
      await expect(page).toHaveTitle(/Family Health Records/);
    });

    test(`STORY-093 ${locale} shows no "2 pages" test box`, async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('home-title')).toBeVisible();
      await expect(page.getByTestId('home-pages')).toHaveCount(0);
      await expect(page.getByRole('main').getByText('2 pages', { exact: true })).toHaveCount(0);
    });

    test(`STORY-093 ${locale} has a main landmark with a tagline and no console errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto('/');
      const main = page.getByRole('main');
      await expect(main).toBeVisible();
      await expect(page.getByTestId('home-title')).toBeVisible();   // Home is ready (S5-B5: the disclaimer checking screen is a `main` too)
      const text = (await main.innerText()).replace(/\s+/g, ' ').trim();
      expect(text).toContain('Family Health Records');
      await expect(main.getByText("Keep your family's medical documents safe and in one place.", { exact: true }), 'the tagline is on Home').toBeVisible();
      expect(errors).toEqual([]);
    });

    for (const vp of VIEWPORTS) {
      test(`STORY-093 ${locale} has no axe violations (${AXE_TAGS.join(', ')}) at ${vp.name}px`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/');
        await expect(page.getByTestId('home-title')).toBeVisible();
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
      });
    }
  });
}

test.describe('STORY-093 home screen in the pseudo-locale en-XA', () => {
  test.use({ locale: 'en-XA' });

  test('STORY-093 en-XA shows accented text that is longer than the English title', async ({ page }) => {
    await page.goto('/');
    const title = (await page.getByTestId('home-title').innerText()).trim();
    expect(title).not.toBe('Family Health Records');
    expect(title).toMatch(/[\u00C0-\u024F]/);
    expect(title.length).toBeGreaterThanOrEqual(Math.ceil('Family Health Records'.length * 1.25));
  });

  test('STORY-093 en-XA renders the tagline pseudo-localised', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('home-title')).toBeVisible();
    const tagline = (await page.locator('.home-tagline').innerText()).trim();
    expect(tagline).not.toBe("Keep your family's medical documents safe and in one place.");
    expect(tagline).toMatch(/[\u00C0-\u024F]/);
    expect(tagline).not.toContain('{{');
  });

  test('STORY-093 en-XA leaves no hard-coded English word on the screen (every word of 3+ letters is accented)', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('home-title')).toBeVisible();
    const text = await page.getByRole('main').innerText();
    const plainWords = text.split(/[^A-Za-z\u00C0-\u024F]+/).filter((w) => /^[A-Za-z]{3,}$/.test(w));
    expect(plainWords, 'words still in plain ASCII: a string is not going through the catalogue').toEqual([]);
  });

  for (const vp of VIEWPORTS) {
    test(`STORY-093 en-XA does not overflow horizontally or clip the title at ${vp.name}px`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await expect(page.getByTestId('home-title')).toBeVisible();
      const m = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="home-title"]') as HTMLElement;
        const r = el.getBoundingClientRect();
        return {
          scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
          left: r.left, right: r.right, elScroll: el.scrollWidth, elClient: el.clientWidth,
        };
      });
      expect(m.scrollW).toBeLessThanOrEqual(m.clientW);
      expect(m.left).toBeGreaterThanOrEqual(0);
      expect(m.right).toBeLessThanOrEqual(m.clientW);
      expect(m.elScroll).toBeLessThanOrEqual(m.elClient + 1);
    });

    test(`STORY-093 en-XA has no axe violations (${AXE_TAGS.join(', ')}) at ${vp.name}px`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await expect(page.getByTestId('home-title')).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
    });
  }
});
