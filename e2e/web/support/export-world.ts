// STORY-087 (S4-9) web e2e world: a synthetic family with REAL stored files. Documents go in through the real functions (create-upload, a PUT to the S3 stand-in,
// complete-upload) as the person who uploads them, so the export fetches them through the real sign-download and the real storage, not through a fake.
// Contract and test ids: docs/testing/s4/S4-9-e2e.md. Everything is synthetic: invented names, example.test, files that say they are synthetic.
import { createHash, randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { fn, idToken, signIn } from '../../support/flow.ts';
import { assertLocalHttp } from '../../support/local-only.ts';
import { randomToken, type Db } from '../../support/seed.ts';
import { sendSetup } from '../../support/setup-retry.ts';
import { WHO, addManagedAdult, must, seedFamily, type Family, type Role } from './family.ts';
import { openSettingsByMore } from './settings.ts';

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** A session access token for a seeded member, through the stand-in provider and Supabase Auth (the same path the app takes). */
export async function accessTokenFor(role: Role): Promise<string> {
  const nonce = randomToken();
  const id = await idToken(WHO[role].identity as 'owner', nonce);
  const r = await signIn(id, nonce);
  if (r.status !== 200) throw new Error(`sign-in answered ${r.status} for ${role}`);
  return ((await r.json()) as { access_token: string }).access_token;
}

export interface SeededDoc { id: string; profileId: string; bytes: Buffer; objectKey: string; type: string; date: string }

/** A tiny PDF that says it is synthetic: starts with `%PDF-` (complete-upload checks the first bytes), unique per call (no duplicate-hash warning). */
export const syntheticPdf = (label: string): Buffer => Buffer.from(`%PDF-1.4\n% synthetic fixture, not a real report: ${label} ${randomUUID()}\n%%EOF\n`, 'utf8');

/** Uploads one file as `by` (a member allowed to add to that profile), marks it ready, and gives it a type and a date. */
export async function uploadDoc(db: Db, by: Role, profileId: string, o: { label: string; type: string; date: string }): Promise<SeededDoc> {
  const token = await accessTokenFor(by);
  const auth = { authorization: `Bearer ${token}` };
  const bytes = syntheticPdf(o.label);
  const created = await sendSetup('create-upload', () => fn('create-upload', { profile_id: profileId, size: bytes.length, sha256: sha(bytes), source_sha256: sha(bytes), mime: 'application/pdf' }, auth));
  if (created.status !== 200) throw new Error(`create-upload answered ${created.status}`);
  const c = (await created.json()) as { document_id: string; url: string; headers?: Record<string, string> };
  assertLocalHttp(c.url, 'the upload address');
  const put = await fetch(c.url, { method: 'PUT', body: new Uint8Array(bytes), headers: c.headers ?? {} });
  if (!put.ok) throw new Error(`the storage stand-in refused the file: ${put.status}`);
  const done = await sendSetup('complete-upload', () => fn('complete-upload', { document_id: c.document_id }, auth));
  if (done.status !== 200) throw new Error(`complete-upload answered ${done.status}`);
  await db.exec(`update public.documents set doc_type = '${o.type}', doc_date = '${o.date}', lab_or_hospital = 'Synthetic Lab' where id = '${c.document_id}'`);
  const key = (await db.rows(`select object_key from public.documents where id = '${c.document_id}'`))[0]![0]!;
  return { id: c.document_id, profileId, bytes, objectKey: key, type: o.type, date: o.date };
}

export interface ExportWorld {
  fam: Family;
  /** the managed adult (no sign-in) the caregiver adds reports for */
  naniProfile: string;
  /** owner's own report, uploaded by the owner */
  own: SeededDoc;
  /** on the caregiver's profile, uploaded by the owner */
  sita: SeededDoc;
  /** on the managed adult's profile, uploaded by the caregiver: "a report added for another person" in her own export */
  nani: SeededDoc;
  /** on the member's profile, moved to the Trash: never in any archive. Its test value is kept (source deleted). */
  trashed: SeededDoc;
  /** every ready, not-trashed document */
  live: SeededDoc[];
}

/** The family only, no documents: the archive then holds people and details only. */
export async function seedBareFamily(db: Db): Promise<Family> {
  return seedFamily(db, ['caregiver', 'member', 'viewer']);
}

/** The family plus four stored files, a managed adult, two lab values (one kept after its report went to the Trash) and nothing in the activity log yet. */
export async function seedExportWorld(db: Db): Promise<ExportWorld> {
  const fam = await seedBareFamily(db);
  const naniProfile = await addManagedAdult(db, fam, { name: 'Nani Synthetic', dob: { y: 1950, m: 3, d: 12 }, relationship: 'parent' });
  const own = await uploadDoc(db, 'owner', fam.owner.profileId, { label: 'owner lab report', type: 'lab_report', date: '2026-03-14' });
  const sita = await uploadDoc(db, 'owner', must(fam, 'caregiver').profileId, { label: 'caregiver prescription', type: 'prescription', date: '2026-05-02' });
  const nani = await uploadDoc(db, 'caregiver', naniProfile, { label: 'managed adult discharge', type: 'discharge_summary', date: '2026-06-20' });
  const trashed = await uploadDoc(db, 'owner', must(fam, 'member').profileId, { label: 'member trashed report', type: 'lab_report', date: '2026-02-01' });
  await db.exec(`update public.documents set deleted_at = now(), deleted_by = '${fam.owner.userId}' where id = '${trashed.id}'`);
  await db.exec(`
    insert into public.lab_values (profile_id, document_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, taken_on, verification_status, origin, source_deleted) values
      ('${own.profileId}', '${own.id}', 1, 'Synthetic LDL 128 mg/dL', '13457-7', '128', 'mg/dL', 128, 'mg/dL', '2026-03-14', 'confirmed', 'manual', false),
      ('${trashed.profileId}', '${trashed.id}', null, 'Synthetic kept value 92 mg/dL', '2093-3', '92', 'mg/dL', 92, 'mg/dL', '2026-02-01', 'confirmed', 'manual', true);`);
  await db.exec('delete from public.activity_log');
  return { fam, naniProfile, own, sita, nani, trashed, live: [own, sita, nani] };
}

/** Settings, then "Your privacy" (CN-5): the screen that holds the export rows. Standard layout (the seeded family has chosen it). */
export async function openPrivacy(page: Page): Promise<void> {
  await openSettingsByMore(page);
  await page.getByTestId('settings-your-privacy').click();
  await expect(page.getByTestId('consent-agreed')).toBeVisible();
}

/** Opens the export screen for a scope from CN-5 and waits until it is ready to start (visible and not disabled). */
export async function openExport(page: Page, scope: 'mine' | 'family'): Promise<void> {
  const row = page.getByTestId(scope === 'family' ? 'export-family' : 'export-mine');
  await expect(row, 'the export row is on the privacy page').toBeVisible(); // a readiness signal with the short expect timeout: a missing row fails in seconds, not at the test timeout
  await row.click();
  const screen = page.getByTestId('export-screen');
  await expect(screen).toBeVisible();
  await expect(screen).toHaveAttribute('data-scope', scope);
  await expect(page.getByTestId('export-start')).not.toHaveAttribute('aria-disabled', 'true');
}

/** Presses the start button and returns the file the browser was asked to save. Registers the download listener first, so the event cannot be missed. */
export async function startAndDownload(page: Page, selector = 'export-start') {
  const pending = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByTestId(selector).click();
  return pending;
}

/** Dates as the app writes them ("20 Dec 2026", en-IN "20 Sept 2026"): the day-month-year of a timestamp in India and in UTC, as the two places the app's formatter may use. */
export function dayMonthYearForms(isoTimestamps: string[]): Set<string> {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const forms = new Set<string>();
  for (const t of isoTimestamps) {
    const d = new Date(t);
    for (const shift of [0, 5.5 * 3600_000]) {
      const x = new Date(d.getTime() + shift);
      forms.add(`${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`);
    }
  }
  return forms;
}
export const readDate = (text: string): string => {
  const m = /(\d{1,2}) ([A-Z][a-z]{2,4}) (\d{4})/.exec(text);
  if (!m) throw new Error('no date "d Mon yyyy" in the text');
  return `${Number(m[1])} ${m[2]!.slice(0, 3)} ${m[3]}`;
};
