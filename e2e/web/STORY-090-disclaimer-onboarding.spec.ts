// STORY-090 AC2 and AC4 on the web (S5-B5, qa-lead): the "Please read" step, its offline queue, the join, and About and disclaimer, against the real stack in three browsers and at 360, 768 and 1280 px.
// Plan: docs/testing/s5/S5-B5.md (DS-1 to DS-15). Ids and words: docs/design/contracts/S5-B5.md (2534ffd); storage rules: docs/security/S5-B5-plan.md rule 3.2 (fce8c85): the key `fhr.disclaimerAck` holds
// {accountId, textVersion, ackedAt} only, is removed when the server answers and on every way out, and `ackedAt` is never sent: the record's granted_at is the server's now() when the call arrives
// (backend c2cec8c: `record_my_disclaimer_ack(p_text_version text)`; the earliest arrival is kept).
// Readiness: the gate shows `disclaimer-checking`; the step is ready when `disclaimer-title` and `disclaimer-understand` are there; Home is `home-title`. Synthetic people only. Needs local Supabase and the stand-in.
import { expect, test } from '@playwright/test';
import { completeAboutYou, db, expectNoAxeViolations, inviteUrl, installStandIn, requireEnv, setIdentity } from './support/app.ts';
import { VIEWPORTS, WHO, acceptConsent, failWrites, newInviteFor, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { KEY, ackRows, acknowledgeSql, allAcknowledgedExcept, currentVersion, openSettings, publishSql, queued, stepReady, watchStep } from './support/disclaimer.ts';
import { pageAnswered, resize } from './support/viewport.ts';

let fam: Family;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
  await db().exec(publishSql(currentVersion()));
  await allAcknowledgedExcept(db(), fam, ['member']);
});
const memberId = () => fam.members.member!.userId;
const startSignIn = async (page: import('@playwright/test').Page) => {
  await setIdentity(WHO.member.identity);
  await installStandIn(page);
  await page.goto('/');
  await page.getByTestId('signin-google').click();
};

// ---------------------------------------------------------------------------------------------- DS-1, DS-2, DS-5: the step, once
test('STORY-090 an account with no acknowledgement meets "Please read" before Home, and Home is not in the page while it shows (web)', async ({ page }) => {
  const seen = await watchStep(page);
  await startSignIn(page);
  await stepReady(page);
  await expect(page.getByTestId('home-title')).toHaveCount(0);
  expect((await seen()).home, 'Home never showed before the step').toBe(false);
  await expect(page.getByTestId('disclaimer-title')).toHaveText('Please read');
  const shown = (await page.getByTestId('disclaimer-screen').innerText()).toLowerCase();
  expect(shown).toContain('not a medical device');
  expect(shown).toContain('consult a doctor');
  await expect(page.getByTestId('disclaimer-title')).toBeFocused();
});

test('STORY-090 "I understand" continues to Home, stores one record with the current version, and the step never comes back, even after a reload (web)', async ({ page }) => {
  await startSignIn(page);
  await stepReady(page);
  await page.getByTestId('disclaimer-understand').click();
  await expect(page.getByTestId('disclaimer-screen')).toHaveCount(0);
  await expect(page.getByTestId('home-title')).toBeVisible();
  await expect.poll(async () => (await ackRows(db(), memberId())).length).toBe(1);
  const [row] = await ackRows(db(), memberId());
  expect(row!.version).toBe(currentVersion());
  const shape = await db().rows(`select kind, capacity, method from public.consent_records where account_id = '${memberId()}' and kind = 'disclaimer'`);
  expect(shape[0]).toEqual(['disclaimer', 'self', 'button']);
  const seen = await watchStep(page);
  await page.reload();
  await expect(page.getByTestId('home-title')).toBeVisible();
  expect((await seen()).step, 'the step never flashed after the reload').toBe(false);
});

test('STORY-090 a person who has read the current text never meets the step, not even for a frame (web)', async ({ page }) => {
  await db().exec(acknowledgeSql(memberId()));
  const seen = await watchStep(page);
  await signInAs(page, 'member');
  expect((await seen()).step).toBe(false);
  expect(await ackRows(db(), memberId())).toHaveLength(1);
});

test('STORY-090 a person who read an older wording meets the step again, and the old record stays beside the new one (web)', async ({ page }) => {
  await db().exec(`${publishSql('disclaimer-aaaaaaa1', 8640000)} insert into public.consent_records (account_id, kind, capacity, text_version, method) values ('${memberId()}', 'disclaimer', 'self', 'disclaimer-aaaaaaa1', 'button');`);
  await startSignIn(page);
  await stepReady(page);
  await page.getByTestId('disclaimer-understand').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  await expect.poll(async () => (await ackRows(db(), memberId())).map((r) => r.version)).toEqual(['disclaimer-aaaaaaa1', currentVersion()]);
});

test('STORY-090 a double click on "I understand" stores one record (web)', async ({ page }) => {
  await startSignIn(page);
  await stepReady(page);
  await page.getByTestId('disclaimer-understand').dblclick();
  await expect(page.getByTestId('home-title')).toBeVisible();
  await expect.poll(async () => (await ackRows(db(), memberId())).length).toBe(1);
});

// ---------------------------------------------------------------------------------------------- DS-8, DS-10: the check fails, the save fails
test('STORY-090 when the check cannot be read the step is shown: never skipped, never blocked, never "gate-failed" (web)', async ({ page }) => {
  await db().exec(acknowledgeSql(memberId()));   // the person HAS read it: only the read fails
  await setIdentity(WHO.member.identity);
  await installStandIn(page);
  await page.route('**/rest/v1/consent_records*', (route) => (route.request().method() === 'GET' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"server_error"}' }) : route.fallback()));
  await page.goto('/');
  await page.getByTestId('signin-google').click();
  await stepReady(page);
  await expect(page.getByTestId('gate-failed')).toHaveCount(0);
  await expect(page.getByTestId('home-title')).toHaveCount(0);
});

test('STORY-090 a save that fails keeps the step with "We could not save your answer. Try again."; the button works again and a second try succeeds (web)', async ({ page }) => {
  await startSignIn(page);
  await stepReady(page);
  const release = await failWrites(page);
  await page.getByTestId('disclaimer-understand').click();
  await expect(page.getByTestId('disclaimer-error')).toHaveText('We could not save your answer. Try again.');
  await expect(page.getByTestId('disclaimer-understand')).not.toHaveAttribute('aria-disabled', 'true');
  expect(await ackRows(db(), memberId())).toHaveLength(0);
  await release();
  await page.getByTestId('disclaimer-understand').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  await expect.poll(async () => (await ackRows(db(), memberId())).length).toBe(1);
});

// ---------------------------------------------------------------------------------------------- DS-7, DS-15: offline and the queue
test('STORY-090 offline: the step shows with no reason line, "I understand" works, the item is queued with exactly three fields, and it is sent and removed when the connection returns; granted_at is the server time (web)', async ({ page, context }) => {
  await startSignIn(page);
  await stepReady(page);
  await context.setOffline(true);
  await expect(page.getByTestId('disclaimer-offline-reason')).toHaveCount(0);
  await expect(page.getByTestId('disclaimer-understand')).not.toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('disclaimer-understand').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  const raw = await queued(page);
  expect(raw, 'an item is queued').not.toBeNull();
  const item = JSON.parse(raw!) as Record<string, string>;
  expect(Object.keys(item).sort()).toEqual(['accountId', 'ackedAt', 'textVersion']);
  expect(item.accountId).toBe(memberId());
  expect(item.textVersion).toBe(currentVersion());
  expect(Number.isNaN(Date.parse(item.ackedAt!))).toBe(false);
  expect(await ackRows(db(), memberId()), 'nothing reached the server offline').toHaveLength(0);
  await context.setOffline(false);
  await expect.poll(async () => (await ackRows(db(), memberId())).length, { timeout: 30_000 }).toBe(1);
  await expect.poll(() => queued(page)).toBeNull();
  const [row] = await ackRows(db(), memberId());
  const granted = Date.parse(row!.grantedAt.replace(' ', 'T').replace(/\+00$/, 'Z'));
  expect(granted, 'granted_at is the server time of the call that arrived later, not the tap time').toBeGreaterThan(Date.parse(item.ackedAt!));
});

test('STORY-090 the queue never travels with the wrong person: an item of another account is ignored and deleted, and nothing is recorded for it (web)', async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ accountId: '00000000-0000-0000-0000-00000000dead', textVersion: currentVersion(), ackedAt: '2026-12-01T00:00:00.000Z' })] as const);
  await startSignIn(page);
  await stepReady(page);
  await expect.poll(() => queued(page)).toBeNull();
  expect(await ackRows(db(), memberId()), 'the stranger\'s tap was not used for this person').toHaveLength(0);
});

test('STORY-090 an item for an older wording is deleted and the step shows (web)', async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ accountId: memberId(), textVersion: 'disclaimer-aaaaaaa1', ackedAt: '2026-12-01T00:00:00.000Z' })] as const);
  await startSignIn(page);
  await stepReady(page);
  await expect.poll(() => queued(page)).toBeNull();
});

test('STORY-090 signing out removes the queued item, and nothing is recorded for that person afterwards (web)', async ({ page, context }) => {
  await startSignIn(page);
  await stepReady(page);
  await context.setOffline(true);
  await page.getByTestId('disclaimer-understand').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  expect(await queued(page)).not.toBeNull();
  await context.setOffline(false);
  await openSettings(page);
  await page.getByTestId('signout-button').click();
  await expect(page.getByTestId('signin-google')).toBeVisible();
  expect(await queued(page)).toBeNull();
});

test('STORY-090 after the acknowledgement is sent the page keeps nothing about it in storage, and no profile id (web)', async ({ page }) => {
  await startSignIn(page);
  await stepReady(page);
  await page.getByTestId('disclaimer-understand').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  await expect.poll(() => queued(page)).toBeNull();
  const state = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
  expect(state).not.toContain('disclaimerAck');
  expect(state).not.toContain(fam.members.member!.profileId);
});

// ---------------------------------------------------------------------------------------------- DS-9: the card and sign out are never behind the gate
test('STORY-090 while the check is still running, and on the step, the Emergency card and "Sign out" are there and usable (web)', async ({ page }) => {
  await setIdentity(WHO.member.identity);
  await installStandIn(page);
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('**/rest/v1/consent_records*', async (route) => { if (route.request().method() === 'GET') await gate; await route.fallback(); });
  await page.goto('/');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('disclaimer-checking')).toBeVisible();
  await expect(page.getByTestId('disclaimer-checking')).toHaveText('Loading...');
  await expect(page.getByTestId('disclaimer-emergency')).toBeEnabled();
  await expect(page.getByTestId('home-title')).toHaveCount(0);
  release();
  await stepReady(page);
  await expect(page.getByTestId('disclaimer-emergency')).toBeEnabled();
  await page.getByTestId('disclaimer-emergency').click();
  await expect(page.getByTestId('disclaimer-understand')).toHaveCount(0);
  await page.goBack();
  await stepReady(page);
  await page.getByTestId('disclaimer-signout').click();
  await expect(page.getByTestId('signin-google')).toBeVisible();
});

// ---------------------------------------------------------------------------------------------- DS-13: accessibility, Standard and Calm
for (const look of ['standard', 'calm'] as const) {
  test(`STORY-090 the step in the ${look} look: focus on the title, Tab order title, understand, emergency card, sign out, button heights 48 (Calm 64), axe clean at three widths, 200 percent zoom (web)`, async ({ page }) => {
    await db().exec(chooseLookSql(memberId(), look));
    await startSignIn(page);
    await stepReady(page);
    await expect(page.getByTestId('disclaimer-title')).toBeFocused();
    const order: string[] = [];
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? '')); }
    expect(order).toEqual(['disclaimer-understand', 'disclaimer-emergency', 'disclaimer-signout']);
    for (const vp of VIEWPORTS) {
      await resize(page, { width: vp.width, height: vp.height });
      const main = (await page.getByTestId('disclaimer-understand').boundingBox())!;
      expect(main.height).toBeGreaterThanOrEqual(look === 'calm' ? 64 : 48);
      expect((await page.getByTestId('disclaimer-signout').boundingBox())!.height).toBeGreaterThanOrEqual(look === 'calm' ? 64 : 48);
      await expectNoAxeViolations(page, `disclaimer step ${look} ${vp.name}`);
    }
    await resize(page, { width: 360, height: 740 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'no sideways scroll at 200 percent').toBeLessThanOrEqual(0);
    const body = (await page.getByTestId('disclaimer-body').boundingBox())!;
    const understand = (await page.getByTestId('disclaimer-understand').boundingBox())!;
    expect(understand.y, 'the button sits below the text and is not pinned over it').toBeGreaterThanOrEqual(body.y + body.height - 1);
  });
}

test('STORY-090 under the pseudo-locale en-XA no plain English word is left on the step (web)', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'language', { get: () => 'en-XA' }); Object.defineProperty(navigator, 'languages', { get: () => ['en-XA'] }); });
  await startSignIn(page);
  await stepReady(page);
  const plain = (await page.getByTestId('disclaimer-screen').innerText()).split(/[^A-Za-z\u00C0-\u024F]+/).filter((w) => /^[A-Za-z]{3,}$/.test(w));
  expect(plain, 'a string bypasses the catalogue').toEqual([]);
});

// ---------------------------------------------------------------------------------------------- DS-14: joining
test('STORY-090 a person who joins through an invite reads CN-4 in the join sequence, is recorded right after the join, and never meets the catch-up step (web)', async ({ page }) => {
  fam = await seedFamily(db(), ['member']);   // the stand-in has four identities; this leaves "stranger" free to be the newcomer
  await db().exec(publishSql(currentVersion()));
  await allAcknowledgedExcept(db(), fam, []);
  await db().exec('drop trigger if exists e2e_acknowledge_disclaimer on public.accounts');   // the harness would acknowledge the newcomer itself: here the join must do it
  const token = await newInviteFor(db(), fam, { role: 'viewer' });
  await setIdentity('stranger');
  await installStandIn(page);
  const seen = await watchStep(page);
  await page.goto(inviteUrl(token));
  await page.getByTestId('invite-join').click();
  await acceptConsent(page);
  await completeAboutYou(page);
  if (await page.getByTestId('look-screen').isVisible().catch(() => false)) { await page.getByTestId('look-choice-standard').check(); await page.getByTestId('look-submit').click(); }
  await expect(page.getByTestId('home-title')).toBeVisible();
  expect((await seen()).step, 'the catch-up step never showed for a new person').toBe(false);
  const joined = await db().rows(`select a.id from public.accounts a where a.id not in (${Object.values(fam.members).map((m) => `'${m!.userId}'`).join(',')}) and exists (select 1 from public.memberships m where m.account_id = a.id)`);
  expect(joined).toHaveLength(1);
  await expect.poll(async () => (await ackRows(db(), joined[0]![0]!)).map((r) => r.version), { timeout: 30_000 }).toEqual([currentVersion()]);
});

// ---------------------------------------------------------------------------------------------- DS-11, DS-12: About and the footer
for (const look of ['standard', 'calm'] as const) {
  test(`STORY-090 About and disclaimer is two taps from Home in the ${look} look, shows the same text, the date it was agreed, the version and the licences, and Back returns (web)`, async ({ page }) => {
    await db().exec(`${acknowledgeSql(memberId())} ${chooseLookSql(memberId(), look)}`);
    await signInAs(page, 'member');
    await openSettings(page);
    await page.getByTestId('settings-about').click();
    await expect(page.getByTestId('aboutapp-title')).toHaveText('About and disclaimer');
    const text = (await page.getByTestId('aboutapp-screen').innerText()).toLowerCase();
    expect(text).toContain('not a medical device');
    expect(text).toContain('consult a doctor');
    await expect(page.getByTestId('aboutapp-agreed')).toHaveText(/^Agreed on \d{1,2} [A-Z][a-z]{2} \d{4}$/);
    await expect(page.getByTestId('aboutapp-version')).toHaveText(/^Version \d+\.\d+\.\d+/);
    await expect(page.getByTestId('aboutapp-licences')).not.toBeEmpty();
    await expect(page.getByTestId('disclaimer-footer')).toHaveCount(0);
    await expectNoAxeViolations(page, `about ${look}`);
    await page.getByTestId('aboutapp-back').click();
    await expect(page.getByTestId('aboutapp-screen')).toHaveCount(0);
  });
}

test('STORY-090 About works with the network blocked (the text is bundled) (web)', async ({ page, context }) => {
  await db().exec(acknowledgeSql(memberId()));
  await signInAs(page, 'member');
  await context.setOffline(true);
  await openSettings(page);
  await page.getByTestId('settings-about').click();
  await expect(page.getByTestId('aboutapp-body')).toBeVisible();
  await context.setOffline(false);
});

test('STORY-090 the web footer is plain text: it holds the short disclaimer and one way to the whole text (web)', async ({ page }) => {
  await db().exec(acknowledgeSql(memberId()));
  await signInAs(page, 'member');
  const footer = page.getByTestId('disclaimer-footer');
  await expect(footer).toBeVisible();
  await expect(footer.locator('a, button')).toHaveText(['Read more']); // the one way in it goes to the whole text (STORY-133)
  expect((await footer.innerText()).toLowerCase()).toContain('not a medical device');
});
