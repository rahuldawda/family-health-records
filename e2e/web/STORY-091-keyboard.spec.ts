// Keyboard-only run (web-qa, chromium): the sign-in button and the whole consent flow are done with Tab, Space and Enter, never the mouse.
// Not asserted: focus order of every control, only that each step can be reached and operated and that focus is visibly somewhere.
import { expect, test, type Page } from '@playwright/test';
import { NOTHING_NEW, counts, freshFamily, joinThroughFlow, newInvite } from '../support/flow.ts';
import { IDENTITIES } from '../support/standin-oidc.ts';
import { completeAboutYou, db, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';

test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
  requireEnv(); await freshFamily(db()); await setIdentity('sister');
});

/** Tabs until the element with this test id has focus (at most 40 presses), so the test fails if it is unreachable. */
async function tabTo(page: Page, testId: string) {
  for (let i = 0; i < 40; i++) {
    if (await page.evaluate((id) => document.activeElement?.getAttribute('data-testid') === id, testId)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`${testId} is not reachable with Tab`);
}

test.describe('STORY-091 keyboard-only (web)', () => {
  test('STORY-085 AC2 the sign-in button is reachable with Tab and Enter signs in', async ({ page }) => {
    await joinThroughFlow(db(), 'sister'); // a member who already joined; the consent tests below start from an unjoined invite
    await installStandIn(page);
    await page.goto('/');
    await expect(page.getByTestId('signin-google')).toBeVisible();
    await tabTo(page, 'signin-google');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('home-title')).toBeVisible();
  });

  test('STORY-091 AC2 the whole consent flow works with Tab, Space and Enter only, and Google is asked only at the end', async ({ page }) => {
    const token = await newInvite(db());
    const google = await installStandIn(page);
    await page.goto(inviteUrl(token));
    await expect(page.getByTestId('invite-preview')).toContainText(/Olive/);
    await tabTo(page, 'invite-join');
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('consent-step')).toContainText(/\b1\b/);
    await tabTo(page, 'consent-next');
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('consent-step')).toContainText(/\b2\b/);
    await tabTo(page, 'consent-understood');
    await expect(page.getByTestId('consent-understood')).toBeFocused();
    await page.keyboard.press('Enter'); // a checkbox ignores Enter: still unticked, and "I agree" does nothing
    await expect(page.getByTestId('consent-understood')).not.toBeChecked();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('consent-understood')).toBeChecked();
    await tabTo(page, 'consent-agree');
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('consent-step')).toContainText(/\b3\b/);
    await tabTo(page, 'consent-next');
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('consent-step')).toContainText(/\b4\b/);
    expect(google.calls()).toBe(0);
    await tabTo(page, 'consent-acknowledge');
    await page.keyboard.press('Enter');
    await completeAboutYou(page, { keyboard: true }); // STORY-100: FS-1 comes first after joining
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(google.calls()).toBe(1);
    expect(await db().rows(`select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${IDENTITIES.sister!.email}' and c.kind <> 'disclaimer'`)).toEqual([['2']]);
  });

  test('STORY-091 AC3 "I agree" pressed with Enter before the box is ticked does not move on and stores nothing', async ({ page }) => {
    const token = await newInvite(db());
    await installStandIn(page);
    await page.goto(inviteUrl(token));
    await expect(page.getByTestId('invite-preview')).toContainText(/Olive/);
    await tabTo(page, 'invite-join'); await page.keyboard.press('Enter');
    await tabTo(page, 'consent-next'); await page.keyboard.press('Enter');
    await expect(page.getByTestId('consent-step')).toContainText(/\b2\b/);
    await tabTo(page, 'consent-agree');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('consent-step')).toContainText(/\b2\b/);
    expect(await counts(db(), IDENTITIES.sister!.email)).toEqual([...NOTHING_NEW]);
  });
});
