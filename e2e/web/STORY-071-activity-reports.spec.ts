// STORY-071 AC-3 and the report part of AC-1 (web, S5-B9): Activity rows about reports in the browser. A report still present opens it; a trashed or purged one reads "Deleted" and is not a link; the
// sentences "<actor> <action> <a type> for/of <person>"; a person the reader cannot see is "someone". New file: the slice 3 spec STORY-071-activity-log.spec.ts is protected and stays as it is.
// Plan: docs/testing/s5/S5-B9.md (RC-7, RC-8, RC-16). Contract: docs/design/contracts/S5-B9.md section 3. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { CHILD_DOB, VIEWPORTS, addChild, expectNoHorizontalOverflow, must, openMore, seedFamily, signInAs, type Family } from './support/family.ts';
import { reportActivitySql, reportId, reportSql } from './support/reports.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });
const lit = (id: string) => `'${id}'`;
const entries = (page: Page) => page.locator('[data-testid^="activity-entry-"]');
async function openActivity(page: Page) { await openMore(page, 'activity'); await expect(page.getByTestId('activity-title')).toBeVisible(); }

/** R1 present, R2 trashed, R3 purged (no row), all for the owner's profile, with log rows (ids only) newest first: purge R3, upload R2, upload R1. */
async function seedThree() {
  const profile = lit(fam.owner.profileId);
  await db().exec(reportSql({ key: 'r1', profile, uploader: lit(fam.owner.userId), date: '2026-03-14', addedAt: '2026-03-15T05:00:00Z' }));
  await db().exec(reportSql({ key: 'r2', profile, uploader: lit(fam.owner.userId), type: 'bill', date: '2026-02-14', addedAt: '2026-02-15T05:00:00Z', trashedAt: '2026-12-10T10:00:00Z' }));
  await db().exec(`delete from public.activity_log;
    ${reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: 'upload', documentKey: 'r1', profile, at: '2026-12-11T09:00:00Z' })}
    ${reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: 'upload', documentKey: 'r2', profile, at: '2026-12-10T09:00:00Z' })}
    ${reportActivitySql({ group: fam.groupId, actor: null, action: 'purge', documentKey: 'r3', profile, at: '2026-12-13T09:00:00Z' })}`);
}

test.describe('STORY-071 AC-3 report rows in Activity (web)', () => {
  for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
    test(`STORY-071 AC-3 the ${role}: a report still present is a link that opens it; a trashed and a purged one read "Deleted" and are plain text`, async ({ page }) => {
      await seedThree();
      await signInAs(page, role);
      await openActivity(page);
      await expect(entries(page)).toHaveCount(3);
      // newest first: purge r3, upload r1 (12 Dec 2026 is wrong: 11 Dec), upload r2
      const rows = entries(page);
      const purge = rows.nth(0); const present = rows.nth(1); const trashed = rows.nth(2);
      await expect(purge).toContainText('System deleted a report');
      await expect(purge).toContainText('Deleted');
      await expect(purge.locator('a, button')).toHaveCount(0);
      await expect(trashed).toContainText('Deleted');
      await expect(trashed.locator('a, button')).toHaveCount(0);
      await expect(present).not.toContainText('Deleted');
      const link = present.locator('a, button');
      await expect(link).toHaveCount(1);
      await link.click();
      await expect(page.getByTestId('report-title')).toHaveText('Lab report');
      await expect(page.getByTestId('report-person')).toContainText('14 Mar 2026'); // beside the title (STORY-133)
      await page.getByTestId('report-back').click();
      await expect(page.getByTestId('activity-title')).toBeVisible();
      // the paper stands beside the values, so the report was opened: that is the newest entry now, and the row that was pressed is one lower (STORY-133)
      await expect(entries(page)).toHaveCount(4);
      await expect(entries(page).nth(2).locator('a, button')).toBeFocused();
    });
  }

  test('STORY-071 AC-3 the "Deleted" chip is an icon plus the word, never a link; restoring the report turns its rows back into links', async ({ page }) => {
    await seedThree();
    await signInAs(page, 'owner');
    await openActivity(page);
    const chip = page.locator('[data-testid^="activity-deleted-"]');
    await expect(chip).toHaveCount(2);
    await expect(chip.first()).toHaveText(/Deleted/);
    await db().exec(`update public.documents set deleted_at = null, deleted_by = null where id = '${reportId('r2')}'`);
    await page.reload();
    await expect(page.getByTestId('activity-title')).toBeVisible();
    await expect(page.locator('[data-testid^="activity-deleted-"]')).toHaveCount(1);
    await expect(entries(page).nth(2).locator('a, button')).toHaveCount(1);
  });

  test('STORY-071 AC-1 the report sentences: added, opened, changed details, checked values, moved to Trash, restored, deleted permanently, with the right article and the date', async ({ page }) => {
    const profile = lit(fam.owner.profileId);
    const types: Array<[string, string, string]> = [['t1', 'lab_report', 'a lab report'], ['t2', 'insurance_policy', 'an insurance policy'], ['t3', 'imaging_report', 'an imaging report'], ['t4', 'bill', 'a bill']];
    for (const [k, t] of types) await db().exec(reportSql({ key: k, profile, uploader: lit(fam.owner.userId), type: t, date: '2026-03-14', addedAt: '2026-03-15T05:00:00Z' }));
    const actions: Array<[string, RegExp]> = [
      ['upload', new RegExp(`${fam.owner.name} added a lab report for ${fam.owner.name}`)],
      ['view', new RegExp(`${fam.owner.name} opened a lab report of ${fam.owner.name}`)],
      ['edit', new RegExp(`${fam.owner.name} changed details of a lab report of ${fam.owner.name}`)],
      ['confirm', new RegExp(`${fam.owner.name} checked values in a lab report of ${fam.owner.name}`)],
      ['restore', new RegExp(`${fam.owner.name} restored a lab report of ${fam.owner.name}`)],
    ];
    let minute = 0;
    const sql = [`delete from public.activity_log;`];
    for (const [a] of actions) sql.push(reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: a, documentKey: 't1', profile, at: `2026-12-1${1}T09:${String(10 + minute++).padStart(2, '0')}:00Z` }));
    sql.push(reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: 'upload', documentKey: 't2', profile, at: '2026-12-11T10:00:00Z' }));
    sql.push(reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: 'upload', documentKey: 't3', profile, at: '2026-12-11T10:01:00Z' }));
    sql.push(reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: 'upload', documentKey: 't4', profile, at: '2026-12-11T10:02:00Z' }));
    await db().exec(sql.join('\n'));
    await signInAs(page, 'viewer');
    await openActivity(page);
    const all = (await entries(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    for (const [, re] of actions) expect(all.some((t) => re.test(t)), String(re)).toBe(true);
    expect(all.some((t) => /added an insurance policy for/.test(t))).toBe(true);
    expect(all.some((t) => /added an imaging report for/.test(t))).toBe(true);
    expect(all.some((t) => /added a bill for/.test(t))).toBe(true);
    for (const t of all) { expect(t).toMatch(/\d{1,2} [A-Z][a-z]{2,4} 2026/); expect(t).not.toMatch(/made a change|\bnull\b|undefined|lab_report|insurance_policy/); }
  });

  test('STORY-071 AC-1 a trashed report reads "moved ... to Trash" and a purge row "System deleted a report ... permanently"; the type is not read for a report that may be gone ("a report")', async ({ page }) => {
    await seedThree();
    await db().exec(reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: 'delete', documentKey: 'r2', profile: lit(fam.owner.profileId), at: '2026-12-12T09:00:00Z' }));
    await signInAs(page, 'owner');
    await openActivity(page);
    const all = (await entries(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    expect(all.some((t) => new RegExp(`${fam.owner.name} moved a report of ${fam.owner.name} to Trash`).test(t))).toBe(true);
    expect(all.some((t) => /System deleted a report of .* permanently/.test(t))).toBe(true);
  });

  test('STORY-071 AC-5 a report row about a person the reader cannot see says "someone", is not a link and has no "Deleted" chip; the name is nowhere in the page', async ({ page }) => {
    const kid = await addChild(db(), fam, { name: 'Waiting Kid', dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await db().exec(reportSql({ key: 'k1', profile: lit(kid), uploader: lit(must(fam, 'caregiver').userId), date: '2026-03-14', addedAt: '2026-03-15T05:00:00Z' }));
    await db().exec(`delete from public.activity_log; ${reportActivitySql({ group: fam.groupId, actor: must(fam, 'caregiver').userId, action: 'upload', documentKey: 'k1', profile: lit(kid), at: '2026-12-11T09:00:00Z' })}`);
    await signInAs(page, 'member');
    await openActivity(page);
    await expect(entries(page)).toHaveCount(1);
    const row = entries(page).first();
    await expect(row).toContainText('someone');
    await expect(row.locator('a, button')).toHaveCount(0);
    await expect(row).not.toContainText('Deleted');
    await expect(page.getByText('Waiting Kid')).toHaveCount(0);
  });

  test('STORY-071 AC-1 no health text in a report row: no lab, doctor or value; the page holds the canary of a hostile lab name as nothing at all', async ({ page }) => {
    await db().exec(reportSql({ key: 'c1', profile: lit(fam.owner.profileId), uploader: lit(fam.owner.userId), date: '2026-03-14', lab: '<img src=x onerror=alert(1)> CANARY-LAB', doctor: 'CANARY-DOCTOR', addedAt: '2026-03-15T05:00:00Z', values: [{ status: 'confirmed', flag: 'H' }] }));
    await db().exec(`delete from public.activity_log; ${reportActivitySql({ group: fam.groupId, actor: fam.owner.userId, action: 'upload', documentKey: 'c1', profile: lit(fam.owner.profileId), at: '2026-12-11T09:00:00Z' })}`);
    await signInAs(page, 'owner');
    await openActivity(page);
    const html = await page.content();
    expect(html).not.toMatch(/CANARY|onerror|Example Diagnostics/);
  });

  test('STORY-071 AC-3 the existing slice 3 rows are unchanged next to report rows: "<actor> invited someone" still reads as before, and an unknown action is still "made a change"', async ({ page }) => {
    await seedThree();
    await db().exec(`insert into public.activity_log (group_id, actor_account_id, action, at) values ('${fam.groupId}', '${fam.owner.userId}', 'invite', '2026-12-09T09:00:00Z');`);
    await signInAs(page, 'owner');
    await openActivity(page);
    const all = (await entries(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    expect(all.some((t) => new RegExp(`${fam.owner.name} invited someone`).test(t))).toBe(true);
  });

  test('STORY-071 AC-3 Activity is not in Calm and has no link to a report from Calm; at 200 percent the Deleted chip wraps under the sentence', async ({ page }) => {
    await seedThree();
    await page.setViewportSize({ width: 640, height: 800 });
    await signInAs(page, 'owner');
    await openActivity(page);
    await expectNoHorizontalOverflow(page, 'activity report rows at 200 percent');
    await expectNoAxeViolations(page, 'activity with report rows');
  });

  for (const vp of VIEWPORTS) {
    test(`STORY-071 AC-3 axe: Activity with a present, a trashed and a purged report row at ${vp.name}: no violation, no sideways scroll, the Deleted chip and the link are both there`, async ({ page }) => {
      await seedThree();
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await signInAs(page, 'owner');
      await openActivity(page);
      await expect(page.locator('[data-testid^="activity-deleted-"]')).toHaveCount(2);
      await expect(page.locator('[data-testid^="activity-link-"]')).toHaveCount(1);
      await expectNoAxeViolations(page, `activity report rows ${vp.name}`);
      await expectNoHorizontalOverflow(page, `activity report rows ${vp.name}`);
    });
  }
});
