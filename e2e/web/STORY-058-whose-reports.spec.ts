// STORY-058 UI on the web (S5-B4, qa-lead): "Whose reports?" (CM-4) against the real stack, in three browsers and at 360, 768 and 1280 px. Plan: docs/testing/s5/S5-B4.md (PC-2 to 5, 7 to 13, 15, 16).
// Ids and words: docs/design/contracts/S5-B4.md. Readiness: `whose-button` exists only once the people and the stored choice have loaded; `[data-loaded-people="true"]` marks that the list settled (OPEN-1).
// Synthetic people only. Needs local Supabase and the stand-in. The Everyone row and the Reports/Trends tabs arrive in S5-B9; the cross-tab half of the one-pick rule is proved in core, here only Home.
import { least } from './support/new-look.ts';
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { CHILD_DOB, OLD_DOB, WHO, addChild, addManagedAdult, newSessionAs, seedFamily, signInAs, tabTo, VIEWPORTS, failWrites, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { addOtherFamily, browserState, buttonText, expectNoButton, openSheet, pickPerson, recordButtonTexts, rows, watchRealWrites, withdrawManaged } from './support/person.ts';
import { pageAnswered, resize } from './support/viewport.ts';

let fam: Family;
let X: string; let Y: string; let K: string; let K2: string; let OTHER: string;
const NAMES = { X: 'Xavier Xtra', Y: 'Yara Yonder', K: 'Kiran Kid', K2: 'Kavi Kid', OTHER: 'Other Family Canary' };

test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
  X = await addManagedAdult(db(), fam, { name: NAMES.X, dob: OLD_DOB, relationship: 'grandparent' });
  Y = await addManagedAdult(db(), fam, { name: NAMES.Y, dob: OLD_DOB, relationship: 'grandparent', by: 'caregiver' });
  await withdrawManaged(db(), Y);
  K2 = await addChild(db(), fam, { name: NAMES.K2, dob: CHILD_DOB(), by: 'owner' });
  K = await addChild(db(), fam, { name: NAMES.K, dob: CHILD_DOB(), by: 'caregiver', approved: false });
  OTHER = await addOtherFamily(db(), NAMES.OTHER);
});

const visibleIds = (f: Family) => [f.owner.profileId, f.members.caregiver!.profileId, f.members.member!.profileId, f.members.viewer!.profileId, X, K2];

// ---------------------------------------------------------------------------------------------------- PC-1, PC-2: the list is what the server returned
for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
  test(`STORY-058 the sheet as the ${role}: exactly the people the server returns, own person first with (you), the right chips, nobody from another family (web)`, async ({ page }) => {
    await signInAs(page, role);
    expect(await buttonText(page)).toBe(`Showing: ${WHO[role].name} (you)`);
    await openSheet(page);
    const list = await rows(page);
    const ownId = fam.members[role]!.profileId;
    expect(list[0]!.id, 'own person first').toBe(ownId);
    expect(list[0]!.text).toContain('(you)');
    const expected = role === 'owner' || role === 'caregiver' ? [...visibleIds(fam), Y, K] : visibleIds(fam);
    expect(list.map((r) => r.id).sort()).toEqual([...expected].sort());
    expect(list.some((r) => r.id === OTHER || r.text.includes(NAMES.OTHER))).toBe(false);
    if (role === 'owner' || role === 'caregiver') {
      await expect(page.getByTestId(`whose-waiting-${K}`)).toHaveText('Waiting for the owner to approve');
      await expect(page.getByTestId(`whose-withdrawn-${Y}`)).toBeVisible();
      for (const id of [K, Y]) expect(list.find((r) => r.id === id)!.disabled, `${id} cannot be chosen`).toBe(true);
      // clicking a row that cannot be chosen changes nothing and writes nothing
      const w = watchRealWrites(page);
      await page.getByTestId(`whose-row-${K}`).click({ force: true });
      await expect(page.getByTestId('whose-sheet')).toBeVisible();
      expect(w.count()).toBe(0);
      expect(await buttonText(page)).toBe(`Showing: ${WHO[role].name} (you)`);
    } else {
      await expect(page.locator('[data-testid^="whose-waiting-"], [data-testid^="whose-withdrawn-"]')).toHaveCount(0);
    }
    for (const r of list.filter((r) => r.id !== K && r.id !== Y)) expect(r.disabled, `${r.id} is choosable`).toBe(false);
    // the selected row: check, the word, aria-current; exactly one
    await expect(page.locator('[data-testid^="whose-selected-"]')).toHaveCount(1);
    await expect(page.getByTestId(`whose-selected-${ownId}`)).toContainText('Selected');
    await expect(page.getByTestId(`whose-row-${ownId}`)).toHaveAttribute('aria-current', 'true');
    // Everyone is not offered on Home
    await expect(page.getByTestId('whose-row-everyone')).toHaveCount(0);
    await expect(page.getByTestId('whose-title')).toHaveText('Whose reports?');
  });
}

// ---------------------------------------------------------------------------------------------------- PC-4, PC-5, PC-13, PC-15: pick, keep in the account, nothing in the browser
test('STORY-058 a pick closes the sheet, changes the button and returns focus; the choice survives a reload and a second browser; picking the selected row writes nothing (web)', async ({ page, browser, baseURL }) => {
  await signInAs(page, 'member');
  await openSheet(page);
  await pickPerson(page, X, NAMES.X);
  await expect(page.getByTestId('whose-button')).toBeFocused();
  await page.reload();
  expect(await buttonText(page)).toBe(`Showing: ${NAMES.X}`);
  const w = watchRealWrites(page);
  await openSheet(page);
  await page.getByTestId(`whose-row-${X}`).click();
  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
  expect(w.count(), 'picking the selected row only closes').toBe(0);
  // a second browser session (its own storage) for the same person shows the same choice: it is kept in the account
  const other = await newSessionAs(browser, baseURL, 'member');
  expect(await buttonText(other)).toBe(`Showing: ${NAMES.X}`);
  await other.context().close();
});

test('STORY-058 nothing about the person is kept in the browser: no storage key is added by a pick, and no storage, cookie, address, history state or title holds the picked name or id (web)', async ({ page }) => {
  await signInAs(page, 'member');
  const before = await browserState(page);
  await openSheet(page);
  await pickPerson(page, X, NAMES.X);
  const after = await browserState(page);
  expect(after.keys.filter((k) => !before.keys.includes(k)), 'no new storage key').toEqual([]);
  expect(after.blob).not.toContain(X);
  expect(after.blob).not.toContain(NAMES.X);
  expect(after.blob).not.toContain('Xavier');
  await page.reload();
  expect(await buttonText(page)).toBe(`Showing: ${NAMES.X}`);
  const reloaded = await browserState(page);
  expect(reloaded.blob).not.toContain(X);
  expect(reloaded.blob).not.toContain(NAMES.X);
});

test('STORY-058 a pick writes nothing about the person to the console and puts no name in a request URL (web)', async ({ page }) => {
  const logs: string[] = []; const urls: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  page.on('request', (r) => urls.push(r.url()));
  await signInAs(page, 'member');
  await openSheet(page);
  await pickPerson(page, X, NAMES.X);
  await page.reload();
  await buttonText(page);
  expect(logs.filter((l) => l.includes(NAMES.X) || l.includes(X))).toEqual([]);
  expect(urls.filter((u) => decodeURIComponent(u).includes(NAMES.X))).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------- PC-7: one choosable person, no button
test('STORY-058 a family of one shows no button, once the people have loaded (web)', async ({ page }) => {
  fam = await seedFamily(db(), []);
  await signInAs(page, 'owner');
  await expectNoButton(page);
});
test('STORY-058 the owner with only a withdrawn adult and a waiting child sees no button: fewer than two choosable people (web)', async ({ page }) => {
  fam = await seedFamily(db(), []);
  const yy = await addManagedAdult(db(), fam, { name: NAMES.Y, dob: OLD_DOB });
  await withdrawManaged(db(), yy);
  await addChild(db(), fam, { name: NAMES.K, dob: CHILD_DOB(), by: 'owner', approved: false });
  await signInAs(page, 'owner');
  await expectNoButton(page);
});

// ---------------------------------------------------------------------------------------------------- PC-9: a person who is gone
test('STORY-058 a chosen person who is no longer available: your own person, one nameless message, no reason, no name; Dismiss closes it (web)', async ({ page }) => {
  await signInAs(page, 'member');
  await openSheet(page);
  await pickPerson(page, X, NAMES.X);
  await withdrawManaged(db(), X);
  await page.reload();
  expect(await buttonText(page)).toBe(`Showing: ${WHO.member.name} (you)`);
  const gone = page.getByTestId('whose-gone');
  await expect(gone).toBeVisible();
  await expect(gone).toHaveText(/This person is not available any more\. Showing you\./);
  await expect(gone).toHaveAttribute('role', 'status');
  const body = await page.locator('body').innerText();
  expect(body).not.toContain(NAMES.X);
  expect(body).not.toMatch(/consent|withdrawn|removed|hidden/i);
  await page.getByTestId('whose-gone-dismiss').click();
  await expect(gone).toHaveCount(0);
  // the cause is not revealed by the sheet either: the person is not in the member's list at all
  await openSheet(page);
  expect((await rows(page)).map((r) => r.id)).not.toContain(X);
});

test('STORY-058 no flash of the wrong person: with a stored choice the button never shows the own person first and then switches (web)', async ({ page }) => {
  await signInAs(page, 'member');
  await openSheet(page);
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/rpc/set_my_person_choice') && r.request().method() === 'POST');
  await pickPerson(page, X, NAMES.X);
  expect((await saved).ok(), 'the choice is stored before the reload').toBe(true);
  const history = await recordButtonTexts(page);
  await page.reload();
  expect(await buttonText(page)).toBe(`Showing: ${NAMES.X}`);
  expect(await history()).toEqual([`Showing: ${NAMES.X}`]);
});

// ---------------------------------------------------------------------------------------------------- PC-8: states
test('STORY-058 the choice cannot be saved: the screen switches anyway and says "We could not remember your choice." (web)', async ({ page }) => {
  await signInAs(page, 'member');
  await openSheet(page);
  await failWrites(page);
  await pickPerson(page, X, NAMES.X);
  await expect(page.getByTestId('whose-not-saved')).toHaveText('We could not remember your choice.');
  await expect(page.getByTestId('whose-not-saved')).toHaveAttribute('role', 'status');
});

test('STORY-058 offline: the loaded list stays readable, the current row stays selectable, every other row is disabled with "Needs a connection" (web)', async ({ page, context }) => {
  await signInAs(page, 'member');
  await openSheet(page);
  await context.setOffline(true);
  await expect(page.getByTestId('offline-banner')).toBeVisible();
  const list = await rows(page);
  const own = fam.members.member!.profileId;
  for (const r of list.filter((r) => r.id !== K && r.id !== Y)) {
    if (r.id === own) { expect(r.disabled).toBe(false); continue; }
    expect(r.disabled, r.id).toBe(true);
    await expect(page.getByTestId(`whose-offline-reason-${r.id}`)).toHaveText('Needs a connection');
  }
  await page.getByTestId(`whose-row-${X}`).click({ force: true });
  await expect(page.getByTestId('whose-sheet')).toBeVisible();
  expect(await buttonText(page)).toBe(`Showing: ${WHO.member.name} (you)`);
  await context.setOffline(false);
});

test('STORY-058 the people cannot be loaded: no button, "This did not load." and one Try again that loads people and choice together (web)', async ({ page }) => {
  await signInAs(page, 'member');
  let failing = true;
  await page.route('**/rest/v1/profiles*', (route) => (failing && route.request().method() === 'GET' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"server_error"}' }) : route.fallback()));
  await page.reload();
  await expect(page.getByTestId('whose-load-retry')).toBeVisible();
  await expect(page.getByTestId('whose-button')).toHaveCount(0);
  await expect(page.getByText('This did not load.')).toBeVisible();
  failing = false;
  await page.getByTestId('whose-load-retry').click();
  expect(await buttonText(page)).toBe(`Showing: ${WHO.member.name} (you)`);
  await expect(page.getByTestId('whose-load-retry')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------- PC-16: the emergency card never waits
test('STORY-058 the Emergency card button is there and usable while the people are still loading (web)', async ({ page }) => {
  await signInAs(page, 'member');
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('**/rest/v1/profiles*', async (route) => { if (route.request().method() === 'GET') await gate; await route.fallback(); });
  await page.reload();
  await expect(page.getByTestId('home-emergency')).toBeVisible();
  await expect(page.getByTestId('home-emergency')).toBeEnabled();
  await expect(page.getByTestId('whose-button')).toHaveCount(0);
  release();
  await buttonText(page);
});

// ---------------------------------------------------------------------------------------------------- PC-10: keyboard
test('STORY-058 keyboard: Enter or Space opens, first focus is on the selected row, arrows move, Enter picks and returns focus, Escape closes and returns focus (web)', async ({ page }) => {
  await signInAs(page, 'member');
  const focusId = () => page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? '');
  await tabTo(page, 'whose-button');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('whose-sheet')).toBeVisible();
  const own = fam.members.member!.profileId;
  await expect.poll(focusId).toBe(`whose-row-${own}`);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
  await expect.poll(focusId).toBe('whose-button');
  await page.keyboard.press('Space');
  await expect(page.getByTestId('whose-sheet')).toBeVisible();
  await expect.poll(focusId).toBe(`whose-row-${own}`);
  const w = watchRealWrites(page);
  await page.keyboard.press('ArrowDown');
  const moved = await focusId();
  expect(moved).toMatch(/^whose-row-/);
  expect(moved).not.toBe(`whose-row-${own}`);
  await page.keyboard.press('ArrowUp');
  await expect.poll(focusId).toBe(`whose-row-${own}`);
  // Escape and moving the focus change nothing and write nothing
  await page.keyboard.press('Escape');
  expect(w.count()).toBe(0);
  // choose with the keyboard: go down until a row that can be chosen and is not the own one
  await page.keyboard.press('Enter');
  await expect.poll(focusId).toBe(`whose-row-${own}`);
  await page.keyboard.press('ArrowDown');
  const target = (await focusId()).replace('whose-row-', '');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
  await expect(page.getByTestId('whose-button')).not.toContainText('(you)');
  await expect.poll(focusId).toBe('whose-button');
  expect(target).not.toBe(own);
});

// ---------------------------------------------------------------------------------------------------- PC-11, PC-12: layout and accessibility, Standard and Calm
for (const look of ['standard', 'calm'] as const) {
  test(`STORY-058 layout and axe with the sheet open, ${look}: a full-width dialog at 360, a popover of 22 rem at 768 and 1280, rows 48 px for a finger (Calm 72), targets 48 or more, no axe violation (web)`, async ({ page }) => {
    const m = fam.members.member!;
    await db().exec(chooseLookSql(m.userId, look));
    await signInAs(page, 'member');
    for (const vp of VIEWPORTS) {
      await resize(page, { width: vp.width, height: vp.height });
      await openSheet(page);
      const sheet = await page.getByTestId('whose-sheet').boundingBox();
      expect(sheet).not.toBeNull();
      if (vp.width === 360) expect(sheet!.width, 'full-width dialog').toBeGreaterThanOrEqual(vp.width - 2);
      else {
        const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
        expect(Math.abs(sheet!.width - 22 * rem), `popover of 22 rem at ${vp.width}`).toBeLessThanOrEqual(4);
      }
      const minRow = look === 'calm' ? 72 : least(vp.width); const min = look === 'calm' ? 48 : least(vp.width);
      for (const r of await page.locator('[data-testid^="whose-row-"]').all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(minRow - 1);
      const close = await page.getByTestId('whose-close').boundingBox();
      expect(close!.height).toBeGreaterThanOrEqual(min);
      expect(close!.width).toBeGreaterThanOrEqual(min);
      const btn = await page.getByTestId('whose-button').boundingBox();
      expect(btn!.height).toBeGreaterThanOrEqual(look === 'calm' ? 56 : min);
      await expectNoAxeViolations(page, `whose-reports ${look} ${vp.name}`);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
    }
  });
}

test('STORY-058 at 200 percent zoom the names and chips wrap and nothing is cut off or scrolls sideways (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await resize(page, { width: 360, height: 740 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
  await openSheet(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'no horizontal overflow').toBeLessThanOrEqual(0);
  for (const r of await page.locator('[data-testid^="whose-row-"]').all()) {
    const clipped = await r.evaluate((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
    expect(clipped, 'a row clips its content').toBe(false);
  }
});

test('STORY-058 under the pseudo-locale en-XA no plain English word is left in the sheet (web)', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'language', { get: () => 'en-XA' }); Object.defineProperty(navigator, 'languages', { get: () => ['en-XA'] }); });
  await signInAs(page, 'owner');
  await openSheet(page);
  const names = [WHO.owner.name, WHO.caregiver.name, WHO.member.name, WHO.viewer.name, NAMES.X, NAMES.Y, NAMES.K, NAMES.K2];
  let text = await page.getByTestId('whose-sheet').innerText();
  for (const n of names) text = text.replaceAll(n, ' ');
  const plain = text.split(/[^A-Za-z\u00C0-\u024F]+/).filter((w) => /^[A-Za-z]{3,}$/.test(w));
  expect(plain, 'a string bypasses the catalogue').toEqual([]);
});
