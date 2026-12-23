// STORY-110 AC1 AC2 AC4 AC5 AC7 (web): a member who agreed to an older text is asked before Home; agreeing records the current versions; "Not now" signs out and records nothing;
// a page with older words says it needs an update; a failed check opens the app and records nothing. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { beginSignIn, seedFamily, signInAs, type Family } from './support/family.ts';

test.beforeEach(async () => { requireEnv(); });

/** A newer privacy text, published before the app's own, so that the member's records (to the app's version) are no longer to the current one. It is removed after the test. */
const NEWER = 'privacy-ffffffff';
test.afterEach(async () => { await db().exec(`delete from public.consent_records where text_version = '${NEWER}'; delete from public.consent_text_versions where text_version = '${NEWER}';`); });

const records = async (fam: Family) => Number((await db().rows(`select count(*) from public.consent_records where account_id = '${fam.members.member!.userId}' and kind = 'privacy_notice'`))[0]![0]);
/** The member agreed to an earlier text than the current one: their record is moved to the harness's older pair. */
const agreedEarlier = (fam: Family) => db().exec(`update public.consent_records set text_version = case kind when 'privacy_notice' then 'privacy-0a1b2c3d' else 'family-4e5f6a7b' end where account_id = '${fam.members.member!.userId}' and kind in ('privacy_notice', 'family_visibility');`);

const toLastPage = async (page: Page) => {
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-understood').check();
  await page.getByTestId('consent-agree').click();
};

test('STORY-110 AC1 AC2 AC5 the member is asked before Home, agrees, is recorded at the current versions, and is not asked again (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  await agreedEarlier(fam);
  await beginSignIn(page, 'member');
  await expect(page.getByTestId('consent-again-title')).toHaveText('We changed our privacy policy');
  await expect(page.getByTestId('consent-again-family')).toBeVisible();
  await toLastPage(page);
  await page.getByTestId('consent-next').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  await expect(page.getByTestId('consent-again-title')).toHaveCount(0);
  await expect(page.getByTestId('consent-step')).toHaveCount(0);
  expect(await records(fam)).toBe(2);
  await page.reload();
  await expect(page.getByTestId('home-title')).toBeVisible();
  await expect(page.getByTestId('consent-step')).toHaveCount(0);
});

test('STORY-110 AC4 "Not now" on the last page signs out and writes nothing (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  await agreedEarlier(fam);
  await beginSignIn(page, 'member');
  await toLastPage(page);
  await page.getByTestId('consent-not-now').click();
  await expect(page.getByTestId('consent-step')).toHaveCount(0);
  await expect(page.getByTestId('signin-google')).toBeVisible();
  expect(await records(fam)).toBe(1);
});

test('STORY-110 AC7 a page that does not hold the current text says it needs an update and asks for nothing (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  await db().exec(`insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', '${NEWER}') on conflict do nothing;`);
  await beginSignIn(page, 'member');
  await expect(page.getByTestId('update-needed-title')).toHaveText('This page needs an update');
  await expect(page.getByTestId('consent-agree')).toHaveCount(0);
  expect(await records(fam)).toBe(1);
});

test('STORY-110 AC1 a check that fails opens the app and records nothing (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  await agreedEarlier(fam);
  await page.route('**/rest/v1/rpc/my_consent_state', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : route.fallback()));
  await signInAs(page, 'member');
  await expect(page.getByTestId('consent-step')).toHaveCount(0);
  await expect(page.getByTestId('update-needed-title')).toHaveCount(0);
  expect(await records(fam)).toBe(1);
});
