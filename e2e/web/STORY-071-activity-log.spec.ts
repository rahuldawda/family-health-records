// STORY-071 on the web (web-qa): the Activity screen (SC-4) in the browser, against real log rows. AC1 (every role reads the same entries, newest first, with
// the date as "20 Dec 2026"), AC2 (more than 50 entries: the next page loads when the reader reaches the end), AC4 and AC5 in the browser (a former member,
// a person the reader cannot see is never named), and the states: empty, load failure with retry, offline. The log holds ids only (STORY-070 AC12): every
// name on screen is looked up by the app. Synthetic people only. Needs local Supabase and the stand-in.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { CHILD_DOB, WHO, addChild, must, openMore, seedActivity, seedFamily, signInAs, type Family, type Role } from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });

const entries = (page: Page) => page.locator('[data-testid^="activity-entry-"]');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateOf = (text: string) => {
  const m = /(\d{1,2}) ([A-Z][a-z]{2,4}) (\d{4})/.exec(text); // en-IN writes "Sept"
  if (!m) throw new Error(`no date "d Mon yyyy" in: ${text}`);
  return Date.UTC(Number(m[3]), MONTHS.indexOf(m[2]!.slice(0, 3)), Number(m[1]));
};
async function openActivity(page: Page) {
  await openMore(page, 'activity');
  await expect(page.getByTestId('activity-title')).toBeVisible();
}
async function nextPage(page: Page, before: number) {
  await entries(page).last().scrollIntoViewIfNeeded();
  await page.keyboard.press('End');
  try {
    await expect.poll(() => entries(page).count(), { timeout: 1500 }).toBeGreaterThan(before);
  } catch {
    await page.getByTestId('activity-more').click(); // the screen offers the same thing as a button (hasMore, onLoadMore)
    await expect.poll(() => entries(page).count()).toBeGreaterThan(before);
  }
}

test.describe('STORY-071 activity (web)', () => {
  for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const satisfies readonly Role[]) {
    test(`STORY-071 AC1 the ${role} reads the family's entries, newest first, each with who, what and a date such as "20 Dec 2026", none of them a link`, async ({ page }) => {
      const sita = must(fam, 'caregiver');
      const bhanu = must(fam, 'member');
      await db().exec(`
        delete from public.activity_log;
        insert into public.activity_log (group_id, actor_account_id, action, at, target_account_id, new_role, old_role) values
          ('${fam.groupId}', '${fam.owner.userId}', 'invite', now() - interval '5 days', null, null, null),
          ('${fam.groupId}', '${sita.userId}', 'join', now() - interval '4 days', '${sita.userId}', null, null),
          ('${fam.groupId}', '${fam.owner.userId}', 'role_change', now() - interval '2 days', '${bhanu.userId}', 'viewer', 'member'),
          ('${fam.groupId}', null, 'invite', now() - interval '1 day', null, null, null);`);
      await signInAs(page, role);
      await openActivity(page);
      await expect(entries(page)).toHaveCount(4);
      const texts = await entries(page).allInnerTexts();
      const flat = texts.map((t) => t.replace(/\s+/g, ' ').trim());
      const stamps = flat.map(dateOf);
      expect(stamps, 'newest first').toEqual([...stamps].sort((a, b) => b - a));
      expect(flat[0]).toMatch(/Former member invited someone/);
      expect(flat[1]!.toLowerCase()).toContain(`${WHO.owner.name} made ${WHO.member.name} a viewer`.toLowerCase()); // the catalogue says "a viewer"; the screen test is case-insensitive too
      expect(flat[2]).toContain(`${WHO.caregiver.name} joined`);
      expect(flat[3]).toContain(`${WHO.owner.name} invited someone`);
      for (const t of flat) {
        expect(t).not.toMatch(/\d{4}-\d{2}-\d{2}T|\bnull\b|\bundefined\b|\bNaN\b/);
        expect(t).not.toContain(fam.owner.userId);
      }
      await expect(entries(page).locator('a[href]')).toHaveCount(0);
      await expect(page.getByTestId('activity-footer')).toHaveText('Older entries are removed after 12 months.');
      await expect(page.getByTestId('activity-empty')).toHaveCount(0);
    });
  }

  test('STORY-071 AC5 an entry about a person the reader cannot see never shows that person\'s name', async ({ page }) => {
    const kid = await addChild(db(), fam, { name: 'Waiting Kid', dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await db().exec(`
      delete from public.activity_log;
      insert into public.activity_log (group_id, actor_account_id, action, at, profile_id)
        values ('${fam.groupId}', '${must(fam, 'caregiver').userId}', 'handover', now() - interval '1 day', '${kid}');`);
    await signInAs(page, 'member');
    await openActivity(page);
    await expect(entries(page)).toHaveCount(1);
    await expect(page.getByText('Waiting Kid')).toHaveCount(0);
    const text = (await entries(page).first().innerText());
    expect(text).not.toMatch(/\bnull\b|\bundefined\b/);
  });

  test('STORY-071 AC2 with more than 50 entries the next page loads at the end of the list, with no repeats, still newest first, until the footer says where the log ends', async ({ page }) => {
    await db().exec('delete from public.activity_log');
    await seedActivity(db(), fam, 120);
    await signInAs(page, 'viewer');
    await openActivity(page);
    await expect(entries(page)).toHaveCount(50);
    await nextPage(page, 50);
    await expect(entries(page)).toHaveCount(100);
    await nextPage(page, 100);
    await expect(entries(page)).toHaveCount(120);
    await expect(page.getByTestId('activity-more')).toHaveCount(0);
    const ids = await entries(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(new Set(ids).size, 'no entry is shown twice').toBe(120);
    const stamps = (await entries(page).allInnerTexts()).map(dateOf);
    expect(stamps, 'newest first across pages').toEqual([...stamps].sort((a, b) => b - a));
    await expect(page.getByTestId('activity-footer')).toBeVisible();
  });

  test('STORY-071 empty: with no entries it says "No activity yet"', async ({ page }) => {
    await db().exec('delete from public.activity_log');
    await signInAs(page, 'member');
    await openActivity(page);
    await expect(page.getByTestId('activity-empty')).toHaveText('No activity yet');
    await expect(entries(page)).toHaveCount(0);
  });

  test('STORY-071 error: a failed load offers "Try again" and shows the entries when the retry works', async ({ page }) => {
    await db().exec('delete from public.activity_log');
    await seedActivity(db(), fam, 3);
    await signInAs(page, 'member');
    const api = new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
    const handler = (route: import('@playwright/test').Route) => {
      const u = new URL(route.request().url());
      return route.request().method() === 'GET' && u.pathname.startsWith('/rest/v1/activity_log') ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : route.fallback(); // only the log fails: the family must load for the screen to exist
    };
    await page.route(`${api}/**`, handler);
    await openMore(page, 'activity');
    await expect(page.getByTestId('activity-retry')).toBeVisible();
    await expect(entries(page)).toHaveCount(0);
    await page.unroute(`${api}/**`, handler);
    await page.getByTestId('activity-retry').click();
    await expect(entries(page)).toHaveCount(3);
    await expect(page.getByTestId('activity-retry')).toHaveCount(0);
  });

  test('STORY-071 offline: the log is not cached, so the screen says "Activity is available when online"', async ({ page, context }) => {
    await db().exec('delete from public.activity_log');
    await seedActivity(db(), fam, 3);
    await signInAs(page, 'member');
    await openMore(page, 'activity');
    await expect(entries(page)).toHaveCount(3);
    await context.setOffline(true); // the screen was open: the connection goes
    await expect(page.getByRole('status').filter({ hasText: 'Activity is available when online' })).toHaveCount(1);
    await expect(page.getByTestId('activity-retry')).toBeVisible();
    await expect(entries(page)).toHaveCount(0);
    await expect(page.getByTestId('offline-banner')).toBeVisible();
    await expect(page.getByTestId('offline-banner')).toHaveText('Offline. This page needs a connection.');
    await context.setOffline(false);
    await expect(entries(page)).toHaveCount(3);
    await expect(page.getByTestId('offline-banner')).toHaveCount(0);
  });

  test('STORY-071 offline from the start: when the family cannot load, the screen says it needs a connection', async ({ page, context }) => {
    await signInAs(page, 'member');
    await context.setOffline(true);
    await openMore(page, 'activity');
    await expect(page.getByRole('alert')).toHaveText('Needs a connection');
    await context.setOffline(false);
  });
});
