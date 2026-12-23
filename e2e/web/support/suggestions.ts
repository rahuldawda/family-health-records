// S5-A8 web e2e helpers (qa-lead): the world (the owner, the people a report may be for, optionally the Calm look), the expected values read from a fixture's expected.json (no value is typed into a test), the words
// read from the English catalogue (no wording is typed into a test), and the rows the Save left in the database. Test ids: docs/design/contracts/S5-A8.md. Plan: docs/testing/s5/S5-A8.md. Synthetic data only.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { DOCUMENT_TYPES } from '../../../packages/core/src/extraction/doc-type.ts';
import { db } from './app.ts';
import { ADULT_DOB, addManagedAdult, seedFamily, signInAs, type Family } from './family.ts';
import { chooseLookSql } from './look.ts';
import { startUpload } from './upload.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
export const FX = (folder: string, file = 'report.pdf') => join(ROOT, 'fixtures/reports', folder, file);
/** the folder of a fixture by its short id, e.g. 'fx01' */
export const fxFolder = (short: string): string => {
  const f = readdirSync(join(ROOT, 'fixtures/reports')).find((n) => n.startsWith(`${short}-`));
  if (!f) throw new Error(`no fixture ${short}`);
  return f;
};
export interface Expected { document: { type: string; date: string; lab_name: string; doctor: string; patient_name: string }; source_type: string }
export const expectedOf = (short: string): Expected => JSON.parse(readFileSync(join(ROOT, 'fixtures/reports', fxFolder(short), 'expected.json'), 'utf8')) as Expected;
/** 'YYYY-MM-DD' as the three boxes the way the app shows them: no zero padding on day and month. */
export const boxesOf = (iso: string) => { const [y, m, d] = iso.split('-'); return { day: String(Number(d)), month: String(Number(m)), year: y! }; };

// ---------- the English words (the catalogue is the only place a wording lives)
const CAT: Record<string, unknown> = Object.assign({}, ...readdirSync(join(ROOT, 'packages/i18n/locales/en')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(ROOT, 'packages/i18n/locales/en', f), 'utf8')) as object));
/** A string of the English catalogue by its key, with {{vars}} filled in. A missing key fails the test with the key's name. */
export function word(key: string, vars: Record<string, string | number> = {}): string {
  const v = key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), CAT);
  if (typeof v !== 'string') throw new Error(`the English catalogue has no string for ${key}`);
  return v.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(vars[k] ?? ''));
}
export const typeWord = (typeKey: string): string => word(`upload.type.${typeKey}`);
/** The nine types in the core's order, read from the core (no key typed here). */
export const TYPE_KEYS: string[] = DOCUMENT_TYPES.map((t) => t.key);

// ---------- the world
export interface World { fam: Family; patientA: string; patientB: string; ravi: string }
/** Resets the database; the owner, plus three people the owner may add for: "Test Patient A" (the name the fixtures print), "Test Patient B" (fx28) and "Ravi Fixture" (a name no fixture prints). */
export async function seedWorld(o: { calm?: boolean; omitA?: boolean; twoAs?: boolean; roles?: Array<'caregiver' | 'member' | 'viewer'> } = {}): Promise<World> {
  const fam = await seedFamily(db(), o.roles ?? []);
  // `omitA`: no person is named like the fixtures' patient (no banner can appear); `twoAs`: two people share that name (the match is not unique, so no banner)
  const patientA = o.omitA ? '' : await addManagedAdult(db(), fam, { name: 'Test Patient A', dob: ADULT_DOB });
  if (o.twoAs) await addManagedAdult(db(), fam, { name: 'test  patient a', dob: ADULT_DOB });
  const patientB = await addManagedAdult(db(), fam, { name: 'Test Patient B', dob: ADULT_DOB });
  const ravi = await addManagedAdult(db(), fam, { name: 'Ravi Fixture', dob: ADULT_DOB });
  if (o.calm) await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
  return { fam, patientA, patientB, ravi };
}
/** For the specs that make the suggester fail: the E2E build reads `window.__FHR_E2E_SUGGEST_FAIL__` when it makes the suggestions and then behaves as the suggester that threw (nothing suggested, no type chosen). */
export async function failTheSuggester(page: Page): Promise<void> {
  await page.addInitScript(() => { (window as unknown as { __FHR_E2E_SUGGEST_FAIL__: boolean }).__FHR_E2E_SUGGEST_FAIL__ = true; });
}
/** Owner signs in, picks the file for the person and waits until UP-7 (Check before saving) is up: the suggestions are final then (contract OPEN-1). */
export async function reviewOf(page: Page, file: string, personId: string): Promise<void> {
  await signInAs(page, 'owner');
  expect(await startUpload(page, file, personId)).toBe('review');
  await expect(page.getByTestId('upload-review-title')).toBeVisible();
}
export const saveButton = (page: Page) => page.getByTestId('upload-save');
export async function save(page: Page): Promise<void> {
  await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  await saveButton(page).click();
  await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
}
export interface Row { profileId: string; type: string; date: string; lab: string; doctor: string; status: string }
/** The documents rows (all of them) as plain fields, newest last. Empty text columns come back as ''. */
export async function rows(): Promise<Row[]> {
  const r = await db().rows(`select profile_id, doc_type, coalesce(doc_date::text, ''), coalesce(lab_or_hospital, ''), coalesce(doctor, ''), status from public.documents order by created_at`);
  return r.map((x) => ({ profileId: x[0]!, type: x[1]!, date: x[2]!, lab: x[3]!, doctor: x[4]!, status: x[5]! }));
}
export const dateBoxes = async (page: Page) => ({
  day: await page.getByTestId('upload-date-day').inputValue(), month: await page.getByTestId('upload-date-month').inputValue(), year: await page.getByTestId('upload-date-year').inputValue(),
});
export async function typeDateBoxes(page: Page, d: { day: string; month: string; year: string }): Promise<void> {
  await page.getByTestId('upload-date-day').fill(d.day); await page.getByTestId('upload-date-month').fill(d.month); await page.getByTestId('upload-date-year').fill(d.year);
}
/** The test ids of the element that has focus, nearest first (an element with no id of its own gives its closest ancestor's). */
export const focusedId = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? '');
/** The test ids of the interactive or focus-order elements the contract lists, in DOM order, for the focus-order checks. */
export const domOrder = (page: Page, ids: string[]): Promise<string[]> => page.evaluate((list) => {
  const all = [...document.querySelectorAll<HTMLElement>('[data-testid]')];
  return all.map((e) => e.getAttribute('data-testid')!).filter((id) => list.includes(id));
}, ids);

/** A one-page PDF with a text layer, one line per entry (so the page text has those lines), made by the test from invented text. Only printable ASCII. */
export function textPdf(lines: string[]): Uint8Array {
  const esc = (t: string) => t.replace(/[\\()]/g, (c) => `\\${c}`);
  const content = lines.map((l, i) => `BT /F1 11 Tf 40 ${780 - i * 16} Td (${esc(l)}) Tj ET`).join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.7\n'; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
