// STORY-087 (S4-9) on the web (web-qa): "Download my data" (CN-6) and the owner's "Export the family's records" (SC-6), through the browser, against real stored files.
// AC4 (the archive downloads in the browser), AC7 (the owner's archive holds every person's reports, values and the family's log, nothing from the Trash), AC8 (only the
// owner is offered the family export), AC1/AC2 for a caregiver's own archive, the edge cases (offline, one file that cannot be fetched, retry) and SR-17 (the owner export is logged,
// and logged first). Plus axe at 360/768/1280 and 200% zoom, and a keyboard-only run. Test ids and the seeded world: docs/testing/s4/S4-9-e2e.md. Synthetic people and files only.
// Needs local Supabase, the stand-in, the functions and the S3 stand-in (pnpm test:local web --grep STORY-087 starts all of them).
import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page, type Route } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { tabToSettingsByMore } from './support/settings.ts';
import { WHO, expectNoHorizontalOverflow, must, newSessionAs, signInAs, tabTo, VIEWPORTS, type Role } from './support/family.ts';
import {
  dayMonthYearForms, openExport, openPrivacy, readDate, seedBareFamily, seedExportWorld, startAndDownload, type ExportWorld,
} from './support/export-world.ts';
import { jsonEntry, readZip } from './support/zip-read.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(120_000); });

const FILE_NAME = /^fhr-(family|my-data)-\d{4}-\d{2}-\d{2}\.zip$/;
const exportEntries = async () => (await db().rows(`select actor_account_id, group_id, target_account_id is null, profile_id is null, old_role is null, new_role is null, invite_id is null
  from public.activity_log where action = 'export'`));

async function saved(download: Download, testInfoPath: string) {
  await download.saveAs(testInfoPath);
  return readZip(await readFile(testInfoPath));
}
const names = (zip: Map<string, Buffer>) => [...zip.keys()].sort();
const docPath = (d: { profileId: string; id: string }) => `documents/${d.profileId}/${d.id}.pdf`;
type Row = Record<string, unknown>;
const rows = (zip: Map<string, Buffer>, name: string) => jsonEntry(zip, name) as Row[];

/** Holds every storage request for the given object keys until `release()`: the page then shows the export mid-way, with no sleeping. */
async function holdStorage(page: Page, keys: string[]) {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route((u) => keys.some((k) => u.pathname.includes(k)), async (route) => { await gate; await route.continue(); });
  return release;
}

test.describe('STORY-087 who is offered what (AC8)', () => {
  for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const satisfies readonly Role[]) {
    test(`STORY-087 AC8 the ${role} ${role === 'owner' ? 'sees both export rows' : 'sees "Download my data" and no family export row'}, and "Delete my account" stays reachable`, async ({ page }) => {
      await seedBareFamily(db());
      await signInAs(page, role);
      await openPrivacy(page);
      await expect(page.getByTestId('export-mine')).toHaveText('Download my data');
      if (role === 'owner') await expect(page.getByTestId('export-family')).toHaveText('Export the family\'s records');
      else await expect(page.getByTestId('export-family'), 'absent from the markup, not just hidden').toHaveCount(0);
      await expect(page.getByTestId('consent-delete-account')).toBeVisible();
      await expect(page.getByTestId('consent-delete-account')).toHaveAttribute('href', '/delete-account');
    });
  }
});

/** Two corrections, written as the database keeps them: an older one on the owner's LDL value and a newer one on the caregiver's own profile. Synthetic. */
async function seedCorrections(w: ExportWorld): Promise<void> {
  const row = (profile: string, doc: string, code: string, reason: string | null, at: string) => `('${profile}', '${doc}', 'correct_reading',
    '{"marker_code":"LDL_C","value_original":"182","unit_original":"mg/dL","flag":"H","verification_status":"pending"}',
    '{"marker_code":"LDL_C","value_original":"128","unit_original":"mg/dL","flag":null,"verification_status":"confirmed","doc_type":"lab_report","doc_date":"2026-03-14"}',
    '${w.fam.owner.userId}', '${code}', ${reason === null ? 'null' : `'${reason}'`}, '${at}')`;
  await db().exec(`insert into public.change_history (profile_id, document_id, action, before, after, actor_account_id, reason_code, reason, at) values
    ${row(w.own.profileId, w.own.id, 'typed_wrong', null, '2026-12-20T06:00:00Z')},
    ${row(w.sita.profileId, w.sita.id, 'other', 'The lab reprinted it', '2026-12-21T06:00:00Z')}`);
}
/** One entry of corrections.json: these keys and no others. */
const entry = (date: string, person: string, reason: string) => ({
  date, at: expect.any(String), person, changed_by: WHO.owner.name, change: 'Value corrected', report: { type: 'lab_report', date: '2026-03-14' },
  before: { test: 'LDL cholesterol', value: '182', unit: 'mg/dL', marked: 'High' }, after: { test: 'LDL cholesterol', value: '128', unit: 'mg/dL', marked: null }, reason,
});

test.describe('STORY-087 the owner export (AC4, AC7, SR-17)', () => {
  test('STORY-087 AC7 the owner downloads one ZIP with every person, every stored report and its values and the family log, and nothing from the Trash', async ({ page }, testInfo) => {
    const w = await seedExportWorld(db());
    await seedCorrections(w);
    await signInAs(page, 'owner');
    await openPrivacy(page);
    await openExport(page, 'family');
    await expect(page.getByTestId('export-last'), 'no export has been made yet').toHaveCount(0);

    const download = await startAndDownload(page);
    expect(download.suggestedFilename()).toMatch(FILE_NAME);
    expect(download.suggestedFilename()).toMatch(/^fhr-family-/);
    const zip = await saved(download, testInfo.outputPath('family.zip'));

    // the manifest: every entry of the layout, one stored file per live report, nothing else
    expect(names(zip)).toEqual([
      'README.txt', 'account.json', 'activity.json', 'corrections.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profiles.json',
      ...w.live.map(docPath),
    ].sort());
    expect(jsonEntry(zip, 'corrections.json'), 'AC10: every correction of the family, newest first').toEqual([
      entry('2026-12-21', WHO.caregiver.name, 'The lab reprinted it'), entry('2026-12-20', WHO.owner.name, 'It was typed wrong before'),
    ]);
    expect(zip.get('README.txt')!.toString('utf8')).toContain('- corrections.json: the corrections of results of the people in this copy');
    // the stored files are the uploaded bytes, whole
    for (const d of w.live) expect(zip.get(docPath(d))!.equals(d.bytes), `the file of ${d.type} on ${d.date}`).toBe(true);
    // nothing from the Trash: no file, no row in the document list, and its id is nowhere in the entry names
    expect(names(zip).some((n) => n.includes(w.trashed.id))).toBe(false);
    const docs = rows(zip, 'documents.json');
    expect(docs.map((d) => d.id).sort()).toEqual(w.live.map((d) => d.id).sort());
    for (const d of docs) for (const k of ['object_key', 'storage_provider', 'sha256']) expect(Object.keys(d), `documents.json must not carry ${k}`).not.toContain(k);
    expect(docs.find((d) => d.id === w.own.id)).toMatchObject({ profile_id: w.own.profileId, doc_type: 'lab_report', doc_date: '2026-03-14' });
    expect(rows(zip, 'missing.json')).toEqual([]);
    // every person of the family, and the people with no sign-in
    expect(rows(zip, 'profiles.json').map((p) => p.full_name).sort()).toEqual([WHO.caregiver.name, WHO.owner.name, WHO.member.name, 'Nani Synthetic', WHO.viewer.name].sort());
    // the values: the one on a live report, and the one kept after its report went to the Trash
    const values = rows(zip, 'lab_values.json');
    expect(values.map((v) => v.raw_text).sort()).toEqual(['Synthetic LDL 128 mg/dL', 'Synthetic kept value 92 mg/dL']);
    expect(values.find((v) => v.raw_text === 'Synthetic kept value 92 mg/dL')).toMatchObject({ source_deleted: true, profile_id: w.trashed.profileId });
    expect(jsonEntry(zip, 'account.json')).toMatchObject({ id: w.fam.owner.userId, email: WHO.owner.email });
    expect(jsonEntry(zip, 'membership.json')).toMatchObject({ role: 'owner', group_id: w.fam.groupId });
    expect(Array.isArray(jsonEntry(zip, 'activity.json'))).toBe(true);
    expect(Array.isArray(jsonEntry(zip, 'emergency_cards.json')), 'the emergency cards are in the owner export, a list').toBe(true);
    const readme = zip.get('README.txt')!.toString('utf8');
    expect(readme).toContain('verification_status');
    expect(readme).toContain('source_deleted');
    expect(readme).toMatch(/keep it private/i);

    // the page says so in words, and nothing in the address or on the page carries a token or a signed link
    await expect(page.getByTestId('export-done')).toContainText('Saved.');
    await expect(page.getByTestId('export-done')).toContainText("Look in your browser's downloads.");
    await expect(page.getByTestId('export-partial')).toHaveCount(0);
    expect(new URL(page.url()).search + new URL(page.url()).hash, 'no token or personal data in the address').toBe('');
    expect(new URL(download.url()).search, 'the saved file has no query string').toBe('');
    expect(await page.content()).not.toMatch(/X-Amz-|access_token|id_token/i);
    await expectNoAxeViolations(page, 'SC-6 after the export');
  });

  test('STORY-087 SR-17 an activity-log entry is written for the owner export, with ids and the action word only, and before the first file is fetched', async ({ page }) => {
    const w = await seedExportWorld(db());
    await signInAs(page, 'owner');
    await openPrivacy(page);
    await openExport(page, 'family');
    expect(await exportEntries(), 'nothing is logged before the owner asks').toEqual([]);

    const release = await holdStorage(page, w.live.map((d) => d.objectKey));
    const pending = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByTestId('export-start').click();
    await expect(page.getByTestId('export-progress')).toContainText(/Adding report \d+ of 3/); // the first file is being held by the test
    expect(await exportEntries(), 'logged first: the entry exists while no file has arrived').toEqual([[w.fam.owner.userId, w.fam.groupId, 't', 't', 't', 't', 't']]);
    release();
    await pending;
    expect(await exportEntries(), 'one export, one entry').toHaveLength(1);
  });

  test('STORY-087 "Last export" shows after an export, with the date, and shows on the owner\'s other device too', async ({ page, browser, baseURL }) => {
    await seedBareFamily(db());
    await signInAs(page, 'owner');
    await openPrivacy(page);
    await openExport(page, 'family');
    await expect(page.getByTestId('export-last')).toHaveCount(0);
    await startAndDownload(page);
    await expect(page.getByTestId('export-done')).toBeVisible();
    const at = (await db().rows(`select to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from public.activity_log where action = 'export'`)).map((r) => r[0]!);
    expect(at).toHaveLength(1);
    const allowed = dayMonthYearForms(at);
    await expect(page.getByTestId('export-last')).toContainText('Last export');
    expect(allowed.has(readDate(await page.getByTestId('export-last').innerText())), 'the date of the export').toBe(true);

    // a second browser session (its own storage) reads the date from the server, not from this page's memory
    const other = await newSessionAs(browser, baseURL, 'owner');
    await openPrivacy(other);
    await openExport(other, 'family');
    await expect(other.getByTestId('export-last')).toContainText('Last export');
    expect(allowed.has(readDate(await other.getByTestId('export-last').innerText()))).toBe(true);
    await other.context().close();
  });

  test('STORY-087 progress is shown in words while files are added, with "Keep this page open", and the start button is off until it is done', async ({ page }) => {
    const w = await seedExportWorld(db());
    await signInAs(page, 'owner');
    await openPrivacy(page);
    await openExport(page, 'family');
    const release = await holdStorage(page, w.live.map((d) => d.objectKey));
    const pending = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByTestId('export-start').click();
    await expect(page.getByTestId('export-progress')).toHaveAttribute('role', 'status');
    await expect(page.getByTestId('export-progress')).toContainText(/Adding report \d+ of 3/);
    await expect(page.getByTestId('export-keep-open')).toHaveText('Keep this page open');
    await expect(page.getByTestId('export-start')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('export-done')).toHaveCount(0);
    release();
    await pending;
    await expect(page.getByTestId('export-done')).toContainText('Saved.');
    await expect(page.getByTestId('export-keep-open')).toHaveCount(0);
  });
});

test.describe('STORY-087 a file that cannot be fetched (edge case)', () => {
  test('STORY-087 one failed file ends in missing.json, the rest are in the archive, the summary names it, and Try again completes the archive', async ({ page }, testInfo) => {
    const w = await seedExportWorld(db());
    await signInAs(page, 'owner');
    await openPrivacy(page);
    await openExport(page, 'family');
    const failing = w.sita;
    const handler = (route: Route) => route.abort('failed');
    const isFailing = (u: URL) => u.pathname.includes(failing.objectKey);
    await page.route(isFailing, handler);

    const first = await saved(await startAndDownload(page), testInfo.outputPath('partial.zip'));
    expect(rows(first, 'missing.json')).toEqual([{ document_id: failing.id }]);
    expect(names(first)).not.toContain(docPath(failing));
    for (const d of [w.own, w.nani]) expect(first.get(docPath(d))!.equals(d.bytes)).toBe(true);
    expect(rows(first, 'documents.json').map((d) => d.id)).toContain(failing.id); // the list says it exists; the file is what is missing
    await expect(page.getByTestId('export-done')).toContainText('Saved, but 1 report is missing');
    await expect(page.getByTestId(`export-missing-${failing.id}`)).toHaveCount(1);
    await expect(page.locator('[data-testid^="export-missing-"]')).toHaveCount(1);
    await expect(page.getByTestId('export-retry')).toHaveText('Try again');
    await expectNoAxeViolations(page, 'SC-6 with a partial failure');

    await page.unroute(isFailing, handler);
    const second = await saved(await startAndDownload(page, 'export-retry'), testInfo.outputPath('complete.zip'));
    expect(rows(second, 'missing.json')).toEqual([]);
    for (const d of w.live) expect(second.get(docPath(d))!.equals(d.bytes)).toBe(true);
    await expect(page.getByTestId('export-partial')).toHaveCount(0);
    await expect(page.getByTestId('export-done')).toContainText('Saved.');
  });
});

test.describe('STORY-087 a caregiver\'s own download (AC1, AC2, AC4)', () => {
  test('STORY-087 AC1 AC2 a caregiver gets her own profile and her own reports, only the type, date and person of what she added for others, nothing of other people, and no log entry', async ({ page }, testInfo) => {
    const w: ExportWorld = await seedExportWorld(db());
    const sita = must(w.fam, 'caregiver');
    await seedCorrections(w);
    await signInAs(page, 'caregiver');
    await openPrivacy(page);
    await openExport(page, 'mine');
    await expect(page.getByTestId('export-note-others')).toHaveText(
      "Reports you added for other people are not in your file; only their date, type and the person's name are listed.");

    const download = await startAndDownload(page);
    expect(download.suggestedFilename()).toMatch(/^fhr-my-data-\d{4}-\d{2}-\d{2}\.zip$/);
    const zip = await saved(download, testInfo.outputPath('mine.zip'));
    expect(names(zip)).toEqual([
      'README.txt', 'account.json', 'activity.json', 'corrections.json', 'documents-for-others.json', 'documents.json', 'emergency_cards.json', 'lab_values.json', 'membership.json', 'missing.json', 'profile.json', docPath(w.sita),
    ].sort());
    expect(jsonEntry(zip, 'corrections.json'), 'AC10: only the corrections of her own values').toEqual([entry('2026-12-21', WHO.caregiver.name, 'The lab reprinted it')]);
    expect(zip.get('README.txt')!.toString('utf8')).toContain('- corrections.json: every correction of your results');
    expect(zip.get(docPath(w.sita))!.equals(w.sita.bytes), 'a report someone else added on her own profile is hers').toBe(true);
    expect(rows(zip, 'documents.json').map((d) => d.id)).toEqual([w.sita.id]);
    // AC2: what she added for someone else is three words and a date, with no file, no id and no storage detail
    expect(jsonEntry(zip, 'documents-for-others.json')).toEqual([{ doc_type: 'discharge_summary', doc_date: '2026-06-20', profile_name: 'Nani Synthetic' }]);
    expect(names(zip).some((n) => n.includes(w.nani.id) || n.includes(w.own.id) || n.includes(w.trashed.id))).toBe(false);
    expect(jsonEntry(zip, 'profile.json')).toMatchObject({ id: sita.profileId, full_name: WHO.caregiver.name });
    expect(rows(zip, 'lab_values.json'), 'no value on her profile').toEqual([]);
    expect(jsonEntry(zip, 'account.json')).toMatchObject({ id: sita.userId, email: WHO.caregiver.email });
    expect(jsonEntry(zip, 'membership.json')).toMatchObject({ role: 'caregiver' });
    expect(Array.isArray(jsonEntry(zip, 'emergency_cards.json')), 'her own card is in her download, a list (empty when she has none)').toBe(true);
    const everything = [...zip.values()].map((b) => b.toString('latin1')).join('\n');
    for (const secret of [WHO.owner.email, w.own.id, w.nani.id, w.trashed.id]) expect(everything.includes(secret), `the archive must not hold ${secret}`).toBe(false);
    expect(await exportEntries(), 'an export of one\'s own data is not logged').toEqual([]);
    await expect(page.getByTestId('export-done')).toContainText('Saved.');
    await expect(page.getByTestId('export-last'), 'the family export line is not on the personal screen').toHaveCount(0);
  });
});

test.describe('STORY-087 offline (edge case)', () => {
  for (const scope of ['mine', 'family'] as const) {
    test(`STORY-087 offline: the ${scope === 'mine' ? 'Download my data' : 'Export the family\'s records'} action is disabled with the reason "Needs a connection", and works again online`, async ({ page, context }) => {
      await seedBareFamily(db());
      await signInAs(page, 'owner');
      await openPrivacy(page);
      await openExport(page, scope); // loaded and enabled first; only then does the network go away
      let downloads = 0;
      page.on('download', () => { downloads++; });
      await context.setOffline(true);
      await expect(page.getByTestId('offline-banner')).toBeVisible();
      await expect(page.getByTestId('export-start')).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('export-reason')).toHaveText('Needs a connection');
      await page.getByTestId('export-start').click({ force: true });
      await expect(page.getByTestId('export-progress')).toHaveCount(0);
      expect(downloads).toBe(0);
      await context.setOffline(false);
      await expect(page.getByTestId('export-start')).not.toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('export-reason')).toHaveCount(0);
    });
  }
});

test.describe('STORY-087 axe, reflow and keyboard', () => {
  const boxes = [...VIEWPORTS.map((v) => ({ name: `${v.name} px`, width: v.width, height: v.height })), { name: '200% zoom (640x370)', width: 640, height: 370 }];
  for (const vp of boxes) {
    test.describe(`STORY-087 at ${vp.name}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      test(`STORY-087 axe is clean and nothing scrolls sideways on the privacy page, the personal export screen and the family export screen at ${vp.name}`, async ({ page }) => {
        await seedBareFamily(db());
        await signInAs(page, 'owner');
        await openPrivacy(page);
        await expectNoHorizontalOverflow(page, `CN-5 at ${vp.name}`);
        await expectNoAxeViolations(page, `CN-5 at ${vp.name}`);
        await openExport(page, 'mine');
        await expect(page.getByTestId('export-title')).toBeVisible();
        await expectNoHorizontalOverflow(page, `CN-6 at ${vp.name}`);
        await expectNoAxeViolations(page, `CN-6 at ${vp.name}`);
        await page.getByTestId('export-back').click();
        await openExport(page, 'family');
        await expect(page.getByTestId('export-title')).toBeVisible();
        await expectNoHorizontalOverflow(page, `SC-6 at ${vp.name}`);
        await expectNoAxeViolations(page, `SC-6 at ${vp.name}`);
      });
    });
  }

  test('STORY-087 keyboard only: the owner reaches the family export with Tab, starts it with Enter, and the file downloads', async ({ page, browserName }, testInfo) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    await seedExportWorld(db());
    await signInAs(page, 'owner');
    await tabToSettingsByMore(page);
    await tabTo(page, 'settings-your-privacy');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('consent-agreed')).toBeVisible();
    await tabTo(page, 'export-family');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('export-screen')).toHaveAttribute('data-scope', 'family');
    await expect(page.getByTestId('export-start')).not.toHaveAttribute('aria-disabled', 'true');
    await tabTo(page, 'export-start');
    const pending = page.waitForEvent('download', { timeout: 60_000 });
    await page.keyboard.press('Enter');
    const zip = await saved(await pending, testInfo.outputPath('keyboard.zip'));
    expect(names(zip)).toContain('missing.json');
    await expect(page.getByTestId('export-done')).toContainText('Saved.');
  });
});
