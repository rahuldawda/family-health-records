// STORY-117 AC3 and AC4 (web acceptance, OD-036, OD-040): a made-up digital report with one value the app is sure of and one it doubts is added through the real UI. With no other step the sure one is in
// the chart, "Unverified"; the doubtful one is in "Values to check" and in no chart. The sure one is then corrected with a reason and is no longer "Unverified". Synthetic people and values only.
// The spec never sets the server switch: AC1 says it is on after the migrations alone, and this is the browser proof of that. With the switch off it fails at the first stored status.
import { correctButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, expectTabState, openDetails, openTest, openTrends, point } from './support/trends.ts';
import { startUpload, tempFile } from './support/upload.ts';
import { valuesPdf } from './support/values-pdf.ts';

// Haemoglobin is read with every piece of evidence; a result printed with "<" always waits for a person (auto-accept-floors.md section 4a, hold c).
const report = () => tempFile('synthetic.pdf', valuesPdf([{ rows: [['Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'], ['TSH', '<0.5', 'mIU/L', '0.4 - 4.0']] }], { date: '12 Mar 2026' }));
const stored = async () => (await db().rows('select id, document_id, marker_code, value_original, verification_status from public.lab_values order by marker_code'))
  .map((r) => ({ id: r[0]!, documentId: r[1]!, marker: r[2]!, value: r[3]!, status: r[4]! }));

/** The Trends read path, `rpc/chart_values`, asked with the signed-in person's own token. Call before signing in. */
function chartReader(page: Page) {
  let session: { authorization: string; apikey: string; origin: string } | undefined;
  page.on('request', (r) => {
    const h = r.headers();
    if (r.url().includes('/rest/v1/') && h.authorization && h.apikey) session = { authorization: h.authorization, apikey: h.apikey, origin: new URL(r.url()).origin };
  });
  return async (profile: string): Promise<{ marker_code: string; value_original: string; verification_status: string }[]> => {
    const res = await fetch(`${session!.origin}/rest/v1/rpc/chart_values`, { method: 'POST', headers: { authorization: session!.authorization, apikey: session!.apikey, 'content-type': 'application/json' }, body: JSON.stringify({ p_profile: profile }) });
    expect(res.status).toBe(200);
    return (await res.json()) as { marker_code: string; value_original: string; verification_status: string }[];
  };
}

for (const look of ['standard', 'calm'] as const) for (const width of [360, 1280] as const) {
  test(`STORY-117 AC3 AC4 ${look} at ${width}: the sure value is in the chart as "Unverified" without any step, the doubtful one only waits; a correction with a reason removes "Unverified" (web)`, async ({ page }) => {
    requireEnv(); test.setTimeout(240_000);
    const fam = await seedFamily(db());
    if (look === 'calm') await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
    const chartValues = chartReader(page);
    await page.setViewportSize({ width, height: width === 360 ? 740 : 800 });
    await signInAs(page, 'owner');
    await expect(page.locator('html')).toHaveAttribute('data-ui-mode', look);
    expect(await startUpload(page, report(), fam.owner.profileId)).toBe('review');
    await T(page, 'upload-save').click();
    await expect(T(page, 'upload-saved')).toBeVisible({ timeout: 60_000 });

    // AC3: the database, the screen, the answer Trends reads
    const [sure, doubt] = await stored();
    expect([sure!.marker, sure!.value, sure!.status]).toEqual(['HGB', '13.2', 'auto_accepted']);
    expect([doubt!.marker, doubt!.value, doubt!.status]).toEqual(['TSH', '<0.5', 'pending']);
    await expect(T(page, 'upload-values-trends')).toContainText('in Trends');
    await expect(T(page, look === 'calm' ? 'upload-values-waiting' : 'upload-check-values')).toContainText('1 value');
    await expectNoAxeViolations(page, `saved ${look} ${width}`);
    expect((await chartValues(fam.owner.profileId)).map((v) => [v.marker_code, v.value_original, v.verification_status])).toEqual([['HGB', '13.2', 'auto_accepted']]);

    await page.goto('/trends');
    await openTrends(page);
    await expectTabState(page, 'content');
    if (look === 'calm') {
      await openTest(page, 'HGB');
      await expect(point(page, sure!.id)).toHaveAttribute('aria-label', /, 13\.2 .*, unverified$/);
      await expect(point(page, doubt!.id)).toHaveCount(0);
      await expect(T(page, 'trend-latest-status')).toContainText('Unverified');
      await T(page, 'trend-list-toggle-1').click();
      await expect(T(page, `trend-row-${sure!.id}`)).toContainText('Unverified');
    } else {
      await T(page, 'trends-row-HGB').click();
      await expect(T(page, `trend-result-${sure!.id}`)).toContainText('13.2');
      await expect(T(page, `trend-result-${sure!.id}`)).toContainText('Unverified');
      await expect(T(page, `trend-result-${doubt!.id}`)).toHaveCount(0);
      await expect(T(page, 'trend-latest-status')).toContainText('Unverified');
    }
    await expectNoAxeViolations(page, `chart ${look} ${width}`);
    await page.goto('/trends');
    await expectTabState(page, 'content');
    if (look === 'calm' && (await T(page, 'trends-more').count())) await T(page, 'trends-more').click();
    await expect(T(page, 'trends-row-HGB')).toBeVisible();
    await expect(page.getByTestId('trends-row-TSH')).toHaveCount(0);

    await page.goto('/values-to-check');
    await expect(T(page, `review-report-${doubt!.documentId}`)).toContainText('1');
    await expectNoAxeViolations(page, `values to check ${look} ${width}`);
    await page.goto(`/values-to-check/${doubt!.id}`);
    await expect(T(page, 'review-read')).toContainText('<0.5');

    // AC4: correct the sure value from its point, with a reason
    if (look === 'calm') {
      await page.goto('/trends');
      await expectTabState(page, 'content');
      await openTest(page, 'HGB');
      await openDetails(page, sure!.id);
      await T(page, `trend-change-${sure!.id}`).click();
    } else {
      await page.goto(`/reports/${sure!.documentId}`);
      await (await correctButton(page, sure!.id)).click();
    }
    await expect(T(page, 'value-sheet')).toBeVisible();
    await T(page, 'value-correct').click();
    await expect(T(page, 'correct-title')).toBeFocused();
    await T(page, 'correct-field').fill('12.4');
    await T(page, 'correct-next').click();
    await expect(T(page, 'reason-title')).toBeFocused();
    await T(page, 'reason-option-read_wrong').click();
    await expectNoAxeViolations(page, `reason ${look} ${width}`);
    await T(page, 'reason-save').click();
    await expect(T(page, 'changes-done')).toHaveText('Value corrected.');
    await T(page, 'value-back').click();
    await expect(T(page, 'value-sheet')).toHaveCount(0);

    if (look === 'calm') {
      await expect(point(page, sure!.id)).toHaveAttribute('aria-label', /, 12\.4 .*, corrected$/);
      await expect(point(page, sure!.id)).not.toHaveAttribute('aria-label', /unverified/);
    } else {
      await page.goto('/trends');
      await T(page, 'trends-row-HGB').click();
      await expect(T(page, `trend-result-${sure!.id}`)).toContainText('12.4');
      await expect(T(page, `trend-result-${sure!.id}`)).toContainText('Corrected');
      await expect(T(page, `trend-result-${sure!.id}`)).not.toContainText('Unverified');
    }
    await expect(T(page, 'trend-latest-status')).not.toContainText('Unverified');
    expect((await stored()).map((v) => [v.marker, v.value, v.status])).toEqual([['HGB', '12.4', 'confirmed'], ['TSH', '<0.5', 'pending']]);
    expect((await db().rows(`select reason_code from public.change_history where lab_value_id = '${sure!.id}'`)).map((r) => r[0])).toEqual(['read_wrong']);
    expect((await chartValues(fam.owner.profileId)).map((v) => [v.marker_code, v.value_original, v.verification_status])).toEqual([['HGB', '12.4', 'confirmed']]);
  });
}
