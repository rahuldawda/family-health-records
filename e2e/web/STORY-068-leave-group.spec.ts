// STORY-068 AC10 and the screens behind AC1, AC7, AC8 on the web (web-qa): the leaver sees what goes with them and what stays before confirming; the owner approves or declines.
// Contract and test ids: docs/testing/SLICE4_ACCEPTANCE.md section S4-5. Needs local Supabase, the stand-in and the slice 2 env. Synthetic people only.
//   Family has `family-leave` (not for the owner) -> /family/leave: `leave-title` "Leave the family", `leave-goes` (what goes with you: your page and the number of reports on it),
//   `leave-stays` ("Reports you added for other people stay with them."), `leave-confirm` "Ask to leave", `leave-cancel`; after asking: `leave-pending` "Waiting for the owner".
//   The owner's `family-requests` lists `leave-request-<id>` rows with `leave-approve-<id>` "Approve" and `leave-decline-<id>` "Decline"; a declined leaver sees `leave-declined` "Your request was declined".
//   The owner opening /family/leave sees `leave-owner-note` "You are the owner. Make someone else the owner first." and no confirm button.
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { addManagedAdult, must, newSessionAs, openFamily, OLD_DOB, seedFamily, signInAs, type Family } from './support/family.ts';

let fam: Family;
let nani: string;
const lookDone = (userId: string) => `do $$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at')
  then update public.accounts set ui_mode_chosen_at = now() where id = '${userId}'; end if; end $$;`;
const doc = (profile: string, by: string, n: number) => `insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values ('${profile}', '${by}', repeat('${n}', 64), repeat('${n + 1}', 64), 'application/pdf', 100, 'ready');`;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
  for (const r of ['owner', 'caregiver', 'member', 'viewer'] as const) await db().exec(lookDone(must(fam, r).userId));
  nani = await addManagedAdult(db(), fam, { name: 'Nani Leave', dob: OLD_DOB, by: 'caregiver' });
  const m = must(fam, 'member');
  // two reports on the member's own page (one uploaded by the caregiver) and one the member added for Nani
  await db().exec(doc(m.profileId, m.userId, 1) + doc(m.profileId, must(fam, 'caregiver').userId, 3) + doc(nani, m.userId, 5));
});
const leavers = () => db().rows(`select status from public.leave_requests order by requested_at`);

test.describe('STORY-068 leave the family (web)', () => {
  test('STORY-068 AC10 before confirming the member sees exactly what goes with them (their page and its 2 reports) and what stays (the report they added for Nani)', async ({ page }) => {
    await signInAs(page, 'member');
    await openFamily(page);
    await page.getByTestId('family-leave').click();
    await expect(page.getByTestId('leave-title')).toHaveText('Leave the family');
    const goes = page.getByTestId('leave-goes');
    await expect(goes).toContainText('2 reports');
    await expect(goes).toContainText(/your page/i);
    await expect(page.getByRole('heading', { name: 'What stays', exact: true })).toBeVisible();
    await expect(page.getByTestId('leave-stays')).toContainText('1 report you added for someone else.');
    // nothing is asked until the button is pressed, and Cancel changes nothing
    expect(await leavers()).toEqual([]);
    await page.getByTestId('leave-cancel').click();
    expect(await leavers()).toEqual([]);
    await page.getByTestId('family-leave').click();
    await page.getByTestId('leave-confirm').click();
    await expect(page.getByTestId('leave-pending')).toHaveText('Waiting for the owner');
    expect(await leavers()).toEqual([['pending']]);
    await expectNoAxeViolations(page, 'leave pending');
  });

  test('STORY-068 AC1 AC3 the owner sees the request with what goes and stays, approves it, and the person is out of the family at once', async ({ page, browser, baseURL }) => {
    const member = await newSessionAs(browser, baseURL, 'member');
    await openFamily(member);
    await member.getByTestId('family-leave').click();
    await member.getByTestId('leave-confirm').click();
    await expect(member.getByTestId('leave-pending')).toBeVisible();
    await signInAs(page, 'owner');
    await openFamily(page);
    await expect(page.getByTestId('family-requests')).toHaveText(/^Leave requests\s*1\s*$/);
    await page.getByTestId('family-requests').click();
    const [[id]] = (await db().rows(`select id from public.leave_requests`)) as [[string]];
    const row = page.getByTestId(`leave-request-${id}`);
    await expect(row).toContainText(must(fam, 'member').name);
    await expect(row).toContainText('2 reports');
    await page.getByTestId(`leave-approve-${id}`).click();
    await page.getByTestId('leave-approve-yes').click();
    await expect(page.getByTestId(`leave-request-${id}`)).toHaveCount(0);
    expect(await leavers()).toEqual([['approved']]);
    // the family no longer lists the member or their page; the member sees only themselves
    await openFamily(page);
    await expect(page.getByText(must(fam, 'member').name)).toHaveCount(0);
    await member.reload();
    await expect(member.getByTestId('home-title')).toBeVisible();
    await openFamily(member);
    await expect(member.getByTestId('family-empty')).toBeVisible();
    await member.context().close();
  });

  test('STORY-068 AC3 Cancel in the "Approve and move?" dialog changes nothing: the request stays pending and the person is still in the family', async ({ page, browser, baseURL }) => {
    const member = await newSessionAs(browser, baseURL, 'member');
    await openFamily(member);
    await member.getByTestId('family-leave').click();
    await member.getByTestId('leave-confirm').click();
    await expect(member.getByTestId('leave-pending')).toBeVisible();
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-requests').click();
    const [[id]] = (await db().rows(`select id from public.leave_requests`)) as [[string]];
    await page.getByTestId(`leave-approve-${id}`).click();
    await expect(page.getByText('Approve and move? This cannot be undone.')).toBeVisible();
    await page.getByTestId('leave-approve-cancel').click();
    await expect(page.getByTestId(`leave-request-${id}`)).toBeVisible();
    expect(await leavers()).toEqual([['pending']]);
    await member.context().close();
  });

  test('STORY-068 AC7 a declined request changes nothing and the person is told "Your request was declined"', async ({ page, browser, baseURL }) => {
    const viewer = await newSessionAs(browser, baseURL, 'viewer');
    await openFamily(viewer);
    await viewer.getByTestId('family-leave').click();
    await viewer.getByTestId('leave-confirm').click();
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-requests').click();
    const [[id]] = (await db().rows(`select id from public.leave_requests`)) as [[string]];
    await page.getByTestId(`leave-decline-${id}`).click();
    await expect.poll(leavers).toEqual([['declined']]);
    await viewer.reload();
    await openFamily(viewer);
    await expect(viewer.getByTestId('leave-declined')).toHaveText('Your request was declined');
    await expect(viewer.getByText(must(fam, 'owner').name)).toBeVisible();
    await viewer.context().close();
  });

  test('STORY-068 AC8 the owner has no Leave button and, opening the page directly, is told "Make someone else the owner first"', async ({ page }) => {
    await signInAs(page, 'owner');
    await openFamily(page);
    await expect(page.getByTestId('family-leave')).toHaveCount(0);
    await page.goto('/family/leave');
    await expect(page.getByTestId('leave-owner-note')).toHaveText('You are the owner. Make someone else the owner first.');
    await expect(page.getByTestId('leave-confirm')).toHaveCount(0);
    expect(await leavers()).toEqual([]);
  });

  test('STORY-068 offline the confirm button says "Needs a connection" and asks nothing', async ({ page, context }) => {
    await signInAs(page, 'member');
    await openFamily(page);
    await page.getByTestId('family-leave').click();
    await expect(page.getByTestId('leave-confirm')).toBeVisible(); // loaded before going offline (readiness wait)
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('leave-confirm')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByText('Needs a connection', { exact: true })).toBeVisible(); // exact: the shared offline banner also contains the words
    expect(await leavers()).toEqual([]);
  });
});
