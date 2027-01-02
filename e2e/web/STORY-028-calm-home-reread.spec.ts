// STORY-028 on the web (S5-B8, web-qa, review of PR #114): coming back to Home shows what the server holds NOW. Calm keeps Home's data provider mounted while another tab is shown,
// so a value confirmed, or a report trashed, in the meantime stayed as it was until a reload. Standard Home is covered by the same two cases as the control.
// The change is made by the service role while the person is away. Synthetic people only (support/summary-data.ts). Waits are on state, never on time.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { beginSignIn } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, expectSummaryState, seedSummaryWorld, type World } from './support/summary.ts';

let w: World;
test.beforeEach(() => { requireEnv(); });
test.setTimeout(90_000); // as the STORY-028 spec: seeding goes through the real join flow on a shared stack; this is only the ceiling

type Look = 'standard' | 'calm';
/** The tabs of each look: Calm's are links, Standard's are the bottom bar or rail. */
const TABS = { standard: { home: 'nav-home', trends: 'nav-trends' }, calm: { home: 'calm-tab-home', trends: 'calm-tab-trends' } } as const;

async function openHome(page: Page, look: Look): Promise<void> {
  w = await seedSummaryWorld(db());
  if (look === 'calm') await db().exec(chooseLookSql(w.fam.owner.userId, 'calm'));
  await beginSignIn(page, 'owner');
  await expect(page.getByTestId(look === 'calm' ? TABS.calm.home : 'home-title')).toBeVisible({ timeout: 45_000 });
  await expectSummaryState(page, 'content');
}
/** Leaves Home for Trends, makes the change on the server, and comes back with the Home tab (no reload). */
async function changeWhileAway(page: Page, look: Look, sql: string): Promise<void> {
  await T(page, TABS[look].trends).click();
  await expect(T(page, 'trends-title')).toBeVisible();
  await expect(T(page, 'trends-loading')).toHaveCount(0);
  await db().exec(sql);
  await T(page, TABS[look].home).click();
  await expect(T(page, 'trends-title')).toHaveCount(0);
  await expectSummaryState(page, 'content');
}

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-028 AC-7 ${look} Home: a value confirmed while another tab is shown is a card on return, and is no longer counted as waiting`, async ({ page }) => {
    await openHome(page, look);
    await expect(T(page, 'summary-card-TG')).toHaveCount(0);
    await expect(T(page, 'review-card-count')).toHaveText(look === 'calm' ? 'Check 1 value' : '1 value to check');
    await expect(T(page, 'summary-waiting-more')).toHaveCount(0);
    await changeWhileAway(page, look, `update public.lab_values set verification_status = 'confirmed', verified_by = '${w.fam.owner.userId}', verified_at = now() where profile_id = '${w.main}' and marker_code = 'TG'`);
    await expect(T(page, 'summary-value-TG')).toHaveText('168');
    await expect(T(page, 'summary-waiting-more')).toHaveCount(0);
    await expect(T(page, 'review-card')).toHaveCount(0);
  });

  test(`STORY-028 AC-7 ${look} Home: a report trashed while another tab is shown is "Source deleted" on return, and its waiting value is no longer counted`, async ({ page }) => {
    await openHome(page, look);
    await expect(T(page, 'summary-card-LDL_C')).toBeVisible();
    await expect(T(page, 'summary-deleted-LDL_C')).toHaveCount(0);
    await expect(T(page, 'review-card-count')).toHaveText(look === 'calm' ? 'Check 1 value' : '1 value to check');
    await expect(T(page, 'summary-waiting-more')).toHaveCount(0);
    // the report that holds the latest LDL and the one waiting value (TG)
    await changeWhileAway(page, look, `update public.documents set deleted_at = now() where id = (select document_id from public.lab_values where profile_id = '${w.main}' and marker_code = 'TG')`);
    await expect(T(page, 'summary-deleted-LDL_C')).toContainText('Source deleted');
    await expect(T(page, 'summary-waiting-more')).toHaveCount(0);
    await expect(T(page, 'review-card')).toHaveCount(0);
  });
}
