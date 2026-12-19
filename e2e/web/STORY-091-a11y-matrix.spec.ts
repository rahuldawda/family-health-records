// Slice 2 accessibility matrix (web-qa, follow-up to the slice 1 STORY-093 matrix): axe (WCAG 2.2 AA) on every new page at 360, 768 and
// 1280 px in en-US, en-IN and en-XA; en-XA must not overflow horizontally on the consent and sign-in screens; and a 640x370 viewport
// stands in for 200% browser zoom of a 1280x740 window (reflow, WCAG 1.4.10) on the consent and invite-only screens.
// Scope: sign-in and consent run on all three browsers; the other surfaces run on chromium only (they share the same components
// and the matrix is the slow part of the job). Needs local Supabase and the stand-in, like the other slice 2 specs.
import { expect, test, type Page } from '@playwright/test';
import { freshFamily, newInvite } from '../support/flow.ts';
import { db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';

test.beforeEach(async () => { requireEnv(); await freshFamily(db()); await setIdentity('sister'); });

const VIEWPORTS = [
  { name: '360', width: 360, height: 740 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
];
const LOCALES = ['en-US', 'en-IN', 'en-XA'];

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const m = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  expect(m.scrollW, `horizontal overflow on ${label}`).toBeLessThanOrEqual(m.clientW);
}
const chromiumOnly = (browserName: string) => test.skip(browserName !== 'chromium', 'chromium only: same components as the all-browser surfaces');

async function openConsent(page: Page) {
  const token = await newInvite(db());
  await installStandIn(page);
  await page.goto(inviteUrl(token));
  await expect(page.getByTestId('invite-preview')).toContainText(/Olive/);
  await page.getByTestId('invite-join').click();
  await expect(page.getByTestId('consent-step')).toContainText('1');
}
/** Visits consent steps 1 to 4 (CN-1..CN-4), calling `check` on each once its step label shows. */
async function eachConsentStep(page: Page, check: (n: number) => Promise<void>) {
  for (const n of [1, 2, 3, 4]) {
    await expect(page.getByTestId('consent-step')).toContainText(new RegExp(`\\b${n}\\b`));
    await check(n);
    if (n === 2) { await page.getByTestId('consent-understood').check(); await page.getByTestId('consent-agree').click(); }
    else if (n < 4) await page.getByTestId('consent-next').click();
  }
}

for (const locale of LOCALES) {
  for (const vp of VIEWPORTS) {
    test.describe(`STORY-091 a11y matrix ${locale} ${vp.name}px`, () => {
      test.use({ locale, viewport: { width: vp.width, height: vp.height } });

      test(`STORY-085 AC1 ${locale} ${vp.name}px sign-in screen has no axe violations${locale === 'en-XA' ? ' and does not overflow' : ''}`, async ({ page }) => {
        await installStandIn(page);
        await page.goto('/');
        await expect(page.getByTestId('signin-google')).toBeVisible();
        await expectNoAxeViolations(page, `sign-in ${locale} ${vp.name}`);
        if (locale === 'en-XA') await expectNoHorizontalOverflow(page, 'sign-in');
      });

      test(`STORY-091 AC2 ${locale} ${vp.name}px consent steps 1 to 4 have no axe violations${locale === 'en-XA' ? ' and do not overflow' : ''}`, async ({ page }) => {
        await openConsent(page);
        await eachConsentStep(page, async (n) => {
          await expectNoAxeViolations(page, `consent step ${n} ${locale} ${vp.name}`);
          if (locale === 'en-XA') await expectNoHorizontalOverflow(page, `consent step ${n}`);
        });
      });

      test(`STORY-067 AC1 ${locale} ${vp.name}px invite preview has no axe violations`, async ({ page, browserName }) => {
        chromiumOnly(browserName);
        const token = await newInvite(db());
        await installStandIn(page);
        await page.goto(inviteUrl(token));
        await expect(page.getByTestId('invite-preview')).toContainText(/Olive/);
        await expectNoAxeViolations(page, `invite preview ${locale} ${vp.name}`);
      });

      test(`STORY-067 AC7 ${locale} ${vp.name}px invite problem screen has no axe violations`, async ({ page, browserName }) => {
        chromiumOnly(browserName);
        await installStandIn(page);
        await page.goto(inviteUrl('A'.repeat(43)));
        await expect(page.getByTestId('invite-problem')).toBeVisible();
        await expectNoAxeViolations(page, `invite problem ${locale} ${vp.name}`);
      });

      test(`STORY-086 AC1 ${locale} ${vp.name}px invite-only screen has no axe violations`, async ({ page, browserName }) => {
        chromiumOnly(browserName);
        await installStandIn(page);
        await setIdentity('stranger');
        await page.goto('/');
        await page.getByTestId('signin-google').click();
        await expect(page.getByTestId('invite-only-title')).toBeVisible();
        await expectNoAxeViolations(page, `invite-only ${locale} ${vp.name}`);
      });

      for (const path of ['/privacy', '/delete-account']) {
        test(`STORY-091 AC1 ${locale} ${vp.name}px ${path} has no axe violations`, async ({ page, browserName }) => {
          chromiumOnly(browserName);
          await page.goto(path);
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
          await expectNoAxeViolations(page, `${path} ${locale} ${vp.name}`);
        });
      }
    });
  }
}

// 200% zoom of a 1280x740 window leaves a 640x370 CSS-pixel viewport (WCAG 1.4.10 reflow): no sideways scrolling, nothing cut off, axe still clean.
test.describe('STORY-091 200% zoom proxy (640x370)', () => {
  test.use({ viewport: { width: 640, height: 370 } });

  test('STORY-091 AC2 consent steps 1 to 4 reflow at 640x370 with no horizontal scroll and the buttons reachable', async ({ page }) => {
    await openConsent(page);
    await eachConsentStep(page, async (n) => {
      await expectNoHorizontalOverflow(page, `consent step ${n} at 200% zoom`);
      await expectNoAxeViolations(page, `consent step ${n} at 200% zoom`);
      const action = page.getByTestId(n === 1 ? 'consent-next' : n === 2 ? 'consent-agree' : n === 3 ? 'consent-next' : 'consent-acknowledge');
      await action.scrollIntoViewIfNeeded();
      await expect(action).toBeVisible();
    });
  });

  test('STORY-086 AC1 invite-only screen reflows at 640x370 with no horizontal scroll', async ({ page }) => {
    await installStandIn(page);
    await setIdentity('stranger');
    await page.goto('/');
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('invite-only-title')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'invite-only at 200% zoom');
    await expectNoAxeViolations(page, 'invite-only at 200% zoom');
  });
});
