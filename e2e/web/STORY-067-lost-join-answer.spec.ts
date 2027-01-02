// STORY-067 (web): redeem-invite commits on the real server and its answer is then lost on the way back. The person is a member, so they land in the family; they are not
// told the sign-in failed and later that the invite is used. redeem-invite is sent once. When nothing was committed, today's message and a signed-out browser stay.
import { expect, test, type Page, type Route } from '@playwright/test';
import { freshFamily, newInvite } from '../support/flow.ts';
import { IDENTITIES } from '../support/standin-oidc.ts';
import { completeAboutYou, db, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';

test.describe.configure({ mode: 'serial' });
test.beforeEach(async () => { requireEnv(); await freshFamily(db()); await setIdentity('sister'); });

const CORS = { 'access-control-allow-origin': '*' };
const members = () => db().rows(`select count(*) from public.memberships m join auth.users u on u.id = m.account_id where u.email = '${IDENTITIES.sister!.email}'`);

async function joinUpToTheEnd(page: Page, lose: (route: Route) => Promise<void>): Promise<() => number> {
  const token = await newInvite(db());
  await installStandIn(page);
  let sent = 0;
  await page.route('**/functions/v1/redeem-invite', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    sent += 1;
    await lose(route);
  });
  await page.goto(inviteUrl(token));
  await page.getByTestId('invite-join').click();
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-understood').check();
  await page.getByTestId('consent-agree').click();
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-acknowledge').click();
  return () => sent;
}

const committedThen: Record<string, (route: Route) => Promise<void>> = {
  'the connection drops': async (route) => { await route.fetch(); await route.abort('connectionreset'); },
  'a 503 with an empty body comes back': async (route) => { await route.fetch(); await route.fulfill({ status: 503, headers: CORS, body: '' }); },
};

for (const [name, lose] of Object.entries(committedThen)) {
  test(`STORY-067 the invite is redeemed but ${name}: the person lands in the family`, async ({ page }) => {
    const sent = await joinUpToTheEnd(page, lose);
    await completeAboutYou(page);
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(sent()).toBe(1);
    expect(await members()).toEqual([['1']]);
  });
}

test('STORY-067 the request never reaches the server: today\'s message, nobody joined and no session is kept', async ({ page }) => {
  const sent = await joinUpToTheEnd(page, async (route) => { await route.fulfill({ status: 503, headers: CORS, body: '' }); });
  await expect(page.getByText('Could not sign you in. Try again.')).toBeVisible();
  expect(sent()).toBe(1);
  expect(await members()).toEqual([['0']]);
  expect(await page.evaluate(() => Object.values(localStorage).join(' '))).not.toMatch(/eyJ/);
});
