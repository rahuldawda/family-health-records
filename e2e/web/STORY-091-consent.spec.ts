// STORY-091 AC2, AC3 in the browser: after the invite preview, four consent screens come BEFORE Google sign-in; each needs an
// explicit action; "Not now" and "No, do not join" close the flow and nothing is stored. The database is checked at each step.
// Contract: SLICE2_ACCEPTANCE.md section 7 (test ids consent-*). Copy is compliance-reviewer's (docs/compliance/CONSENT.md C2..C6);
// this spec asserts structure and the claims in STORY-091, not the exact sentences. Numbering: the design's CN-1..CN-4 are CONSENT.md's C2, C3, C4, C6
// (CN-1 = C2 what we keep, CN-2 = C3 family visibility, CN-3 = C4 where data lives, CN-4 = C6 please read).
import { expect, test } from '@playwright/test';
import { NOTHING_NEW, counts, freshFamily, newInvite } from '../support/flow.ts';
import { IDENTITIES } from '../support/standin-oidc.ts';
import { completeAboutYou, db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';

test.describe.configure({ mode: 'serial' });
const sister = IDENTITIES.sister!.email;
let token: string;
test.beforeEach(async () => { requireEnv(); await freshFamily(db()); token = await newInvite(db()); await setIdentity('sister'); });

async function toConsent(page: import('@playwright/test').Page) {
  const google = await installStandIn(page);
  await page.goto(inviteUrl(token));
  await expect(page.getByTestId('invite-preview')).toContainText(/Olive/);
  await page.getByTestId('invite-join').click();
  return google;
}

test.describe('STORY-091 consent screens before sign-in (web)', () => {
  test('STORY-091 AC2 the screens come in order, each says "Step n of 4", and Google is not asked until the last one', async ({ page }) => {
    const google = await toConsent(page);
    for (const n of [1, 2, 3, 4]) {
      await expect(page.getByTestId('consent-step')).toContainText(`Step ${n} of 4`);
      expect(google.calls(), `Google asked before step ${n}`).toBe(0);
      expect(await counts(db(), sister)).toEqual([...NOTHING_NEW]);
      await expectNoAxeViolations(page, `consent step ${n}`);
      if (n === 2) { await page.getByTestId('consent-understood').check(); await page.getByTestId('consent-agree').click(); }
      else if (n < 4) await page.getByTestId('consent-next').click();
    }
  });

  test('STORY-091 AC2 the family-visibility screen says everyone in the family can see every person and every report, before sign-in', async ({ page }) => {
    await toConsent(page);
    await page.getByTestId('consent-next').click();
    const text = await page.getByTestId('consent-body').innerText();
    expect(text).toMatch(/everyone in your (family|group)/i);
    expect(text).toMatch(/every person|everyone's/i);
    expect(text).toMatch(/report|paper/i);
    expect(text).toMatch(/viewer/i);
  });

  test('STORY-091 compliance CN-1 links to the policy ("Read how your data is used") and says accounts are for people 18 or over', async ({ page }) => {
    await toConsent(page);
    await expect(page.getByRole('link', { name: /how your data is used/i })).toHaveAttribute('href', '/privacy');
    await expect(page.getByTestId('consent-body')).toContainText(/18 or over|18 or older|aged 18/i);
  });

  test('STORY-091 compliance CN-1 (CONSENT.md C2) lists the data kept and why, and says there are no ads and no sale of data', async ({ page }) => {
    await toConsent(page);
    await expect(page.getByTestId('consent-step')).toContainText('Step 1 of 4');
    const text = await page.getByTestId('consent-body').innerText();
    expect(text).toMatch(/name/i);
    expect(text).toMatch(/email/i);
    expect(text).toMatch(/report|paper/i);
    expect(text).toMatch(/why|purpose|to show/i);
    expect(text).toMatch(/no ads|not show ads|do not show ads/i);
    expect(text).toMatch(/not sell|no sale|never sell/i);
  });

  test('STORY-091 AC3 going Back from the family-visibility screen and forward again leaves the box unticked in the real UI', async ({ page }) => {
    await toConsent(page);
    await page.getByTestId('consent-next').click();
    await page.getByTestId('consent-understood').check();
    await page.getByTestId('consent-back').click();
    await expect(page.getByTestId('consent-step')).toContainText('Step 1 of 4');
    await page.getByTestId('consent-next').click();
    await expect(page.getByTestId('consent-understood')).not.toBeChecked();
  });

  test('STORY-091 AC3 the checkbox is unticked and "I agree" is disabled until it is ticked', async ({ page }) => {
    await toConsent(page);
    await page.getByTestId('consent-next').click();
    await expect(page.getByTestId('consent-understood')).not.toBeChecked();
    // The app keeps the button focusable and announces why (aria-describedby), so the contract is aria-disabled, not the disabled attribute.
    await expect(page.getByTestId('consent-agree')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('consent-understood').check();
    await expect(page.getByTestId('consent-agree')).toHaveAttribute('aria-disabled', 'false');
  });

  test('STORY-091 AC3 "Not now" on the first screen closes the flow, returns to sign-in and stores nothing', async ({ page }) => {
    const google = await toConsent(page);
    await page.getByTestId('consent-not-now').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    expect(google.calls()).toBe(0);
    expect(await counts(db(), sister)).toEqual([...NOTHING_NEW]);
  });

  test('STORY-091 AC3 "No, do not join" on the family-visibility screen closes the flow and stores nothing', async ({ page }) => {
    const google = await toConsent(page);
    await page.getByTestId('consent-next').click();
    await page.getByTestId('consent-understood').check();
    await page.getByTestId('consent-decline').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    expect(google.calls()).toBe(0);
    expect(await counts(db(), sister)).toEqual([...NOTHING_NEW]);
  });

  test('STORY-091 AC2 the last screen\'s "I understand" starts Google, and then the family has the new member with two consent records', async ({ page }) => {
    const google = await toConsent(page);
    await page.getByTestId('consent-next').click();
    await page.getByTestId('consent-understood').check();
    await page.getByTestId('consent-agree').click();
    await page.getByTestId('consent-next').click();
    expect(google.calls()).toBe(0);
    await page.getByTestId('consent-acknowledge').click();
    await completeAboutYou(page); // STORY-100: FS-1 comes first after joining
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(google.calls()).toBe(1);
    expect(await db().rows(`select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${sister}' and c.kind <> 'disclaimer'`)).toEqual([['2']]);
  });
});
