// Playwright helpers for the S5-A11 specs (qa-lead, 22 Dec 2026): "Values to check" (STORY-014), the Home card and the O1 routing (STORY-013 AC-8). NEW file; the protected helpers are used, never edited.
// Ids and words: docs/design/contracts/S5-A11.md. Plan: docs/testing/s5/S5-A11.md. Data: e2e/support/seed-review-data.ts (REAL stored reports, so the device fetches, draws and cuts them). Synthetic people only.
// Waits are on state (an id appears or goes, a count settles), never on time. The hold of an answer is released by LEAVING (Back) or by the next answer, not by waiting for the snackbar.
import { expect, type Locator, type Page } from '@playwright/test';
import type { Db } from '../../support/seed.ts';
import { IDS } from '../../support/seed.ts';
import { DOCS, ROWS, pendingOf, seedReviewData, type DocKey, type ReviewWorld, type RowSpec } from '../../support/seed-review-data.ts';
import { chooseLookSql } from './look.ts';
import { seedFamily, type Family, type Role } from './family.ts';

export const T = (page: Page, id: string): Locator => page.getByTestId(id);

export interface World { fam: Family; data: ReviewWorld; /** the member's own person holds one waiting value (a Member may answer for it) */ memberOwn: ReviewWorld | null; ownerName: string }

/** The family (owner, caregiver, member, viewer by default), the owner's own person "Olive Owner" holds the REVIEW rows, the member's own person one waiting value. `calm` puts the owner in the Calm look. */
export async function seedReviewWorld(db: Db, o: { roles?: Array<Exclude<Role, 'owner'>>; calm?: boolean; rows?: RowSpec[] } = {}): Promise<World> {
  const fam = await seedFamily(db, o.roles ?? ['caregiver', 'member', 'viewer']);
  const data = await seedReviewData(db, { identity: 'owner', verifier: fam.owner.userId, profile: IDS.ownerProfile, rows: o.rows });
  let memberOwn: ReviewWorld | null = null;
  const member = fam.members.member;
  if (member) {
    const one = ROWS.filter((r) => r.key === 'LDL').map((r) => ({ ...r, key: 'OWNLDL', doc: 'A' as DocKey }));
    memberOwn = await seedReviewData(db, { identity: 'owner', verifier: fam.owner.userId, profile: member.profileId, rows: one, salt: 5 });
  }
  if (o.calm) await db.exec(chooseLookSql(fam.owner.userId, 'calm'));
  return { fam, data, memberOwn, ownerName: fam.owner.name };
}

// ------------------------------------------------------------------------------------------------------------------ what the seed says (nothing typed in a spec)
export const rowBy = (key: string): RowSpec => ROWS.find((r) => r.key === key)!;
export const idOf = (w: World, key: string): string => w.data.ids[key]!;
export const docOf = (w: World, key: DocKey): string => w.data.docs[key].id;
/** The reports that still have a waiting value, newest first (undated last), with the numbers the report row says: checked of total. Accepted values (O1) are in neither number. */
export function expectedReports(rows: RowSpec[] = ROWS): Array<{ doc: DocKey; waiting: number; checked: number; total: number; date: string | null }> {
  return [...DOCS].sort((a, b) => (a.date === b.date ? 0 : a.date === null ? 1 : b.date === null ? -1 : a.date < b.date ? 1 : -1))
    .map((d) => {
      const mine = rows.filter((r) => r.doc === d.key);
      const waiting = mine.filter((r) => r.status === 'pending').length; const checked = mine.filter((r) => r.status === 'confirmed').length;
      return { doc: d.key, waiting, checked, total: waiting + checked, date: d.date };
    }).filter((r) => r.waiting > 0);
}
/** The waiting values of the newest report in the order of the queue (page, then top to bottom). */
export const queueOrder = (rows: RowSpec[] = ROWS): RowSpec[] => {
  const first = expectedReports(rows)[0]!.doc;
  return pendingOf(rows).filter((r) => r.doc === first).sort((a, b) => a.page - b.page || (a.box?.[1] ?? 9) - (b.box?.[1] ?? 9));
};
export const plural = (n: number, one: string, other: string) => (n === 1 ? one : other);
/** "25 values to check", the title (contract section 2, `review.card.count`). */
export const sizeWords = (values: number) => `${values} ${plural(values, 'value', 'values')} to check`;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dmy = (iso: string): string => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m! - 1]} ${y}`; };

// ------------------------------------------------------------------------------------------------------------------ the screens
/** VR-1 is drawn: the title, the loading marker gone, and one of the exclusive states. Returns which. */
export async function listReady(page: Page): Promise<'list' | 'done' | 'error' | 'offline'> {
  // STORY-127: Back from a value that was opened from a report's page goes to that page first
  await expect(T(page, 'review-title').or(T(page, 'check-back'))).toBeVisible();
  if (await T(page, 'check-back').count()) await T(page, 'check-back').click();
  await expect(T(page, 'review-title')).toBeVisible();
  await expect(T(page, 'review-loading')).toHaveCount(0);
  const ids = ['review-list', 'review-done', 'review-error', 'review-offline'] as const;
  await expect(page.locator(ids.map((i) => `[data-testid="${i}"]`).join(', ')).first()).toBeVisible();
  for (const i of ids) if ((await T(page, i).count()) > 0) return i.replace('review-', '') as 'list' | 'done' | 'error' | 'offline';
  throw new Error('no VR-1 state is visible');
}
/** Opens VR-1 by address, as a signed-in person (the session is in the browser, so a new address keeps it), and waits for the list. */
export async function openList(page: Page): Promise<'list' | 'done' | 'error' | 'offline'> { await page.goto('/values-to-check'); return listReady(page); }
/** VR-2 or VR-4 is ready: the title and the progress line, the picture's loading marker gone, and the picture or its failure shown. */
export async function checkReady(page: Page): Promise<void> {
  await expect(T(page, 'review-check-title').or(T(page, 'unreadable-title'))).toBeVisible();
  await expect(T(page, 'review-crop-loading')).toHaveCount(0, { timeout: 20_000 }); // the app gives one picture up to 25 s (DRAW_MS in review/pictures.ts)
  await expect(T(page, 'review-crop').locator('img').or(T(page, 'review-crop-failed')).first()).toBeVisible();
}
/** Opens one value by address (the ids only are in it) and waits for it. */
export async function openValue(page: Page, valueId: string): Promise<void> { await page.goto(`/values-to-check/${valueId}`); await checkReady(page); }
/** From VR-1 to the first waiting value: Start checking, then "Check one at a time" on the report's page (STORY-127). */
export async function start(page: Page): Promise<void> { await T(page, 'review-start').click(); await T(page, 'check-one-by-one').click(); await checkReady(page); }
export const text = async (loc: Locator): Promise<string> => ((await loc.innerText()) ?? '').replace(/\s+/g, ' ').trim();

/** Presses Yes and waits until the next value (or the end of the report) is drawn: the snackbar and a changed progress line, in one render. */
export async function pressYes(page: Page): Promise<void> {
  const progress = T(page, 'review-check-progress');
  const before = (await progress.count()) ? await text(progress) : '';
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await expect.poll(async () => ((await progress.count()) ? text(progress) : 'gone')).not.toBe(before);
}
/** Answers every waiting value with whatever the screen offers (Yes; "Not a test result" for an unreadable row; Carry on after a report), until the done state. Bounded; no waiting on time. */
export async function answerAll(page: Page, max = 40): Promise<number> {
  let n = 0;
  for (let i = 0; i < max; i++) {
    const yes = T(page, 'review-yes'); const unread = T(page, 'unreadable-title'); const carry = T(page, 'review-rest-carry-on'); const done = T(page, 'review-done'); const list = T(page, 'review-list');
    await expect(yes.or(unread).or(carry).or(done).or(list).first()).toBeVisible();
    if (await done.count()) return n;
    if (await carry.count()) { await carry.click(); continue; }
    if (await list.count()) { await T(page, 'review-start').click(); await T(page, 'check-one-by-one').click(); continue; }
    if (await unread.count()) { await T(page, 'unreadable-more').click(); await T(page, 'review-not-result').click(); n++; continue; }
    await yes.click(); n++;
  }
  throw new Error('the review did not end');
}

// ------------------------------------------------------------------------------------------------------------------ what the page sent
export interface Patch { url: string; body: Record<string, unknown> | null; keepalive: boolean }
export interface Watch {
  patches: () => Patch[]; signs: () => number; requests: () => string[]; consoleLines: () => string[];
}
const jsonOf = (raw: string | null): Record<string, unknown> | null => { if (raw === null) return null; try { return JSON.parse(raw) as Record<string, unknown>; } catch { return null; } };
/** Records the requests the review makes (PATCHes with their bodies, sign-download POSTs, every URL), the console, and CSP violations. Call before the first navigation. */
export async function watch(page: Page): Promise<Watch> {
  const patches: Patch[] = []; const urls: string[] = []; const lines: string[] = []; let signs = 0;
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective}`));
  });
  page.on('request', (r) => {
    urls.push(r.url());
    if (r.method() === 'PATCH' && r.url().includes('/rest/v1/lab_values')) patches.push({ url: r.url(), body: jsonOf(r.postData()), keepalive: false });
    if (r.method() === 'POST' && r.url().includes('/functions/v1/sign-download')) signs++;
  });
  page.on('console', (m) => lines.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => lines.push(`pageerror: ${e.message}`));
  return {
    patches: () => patches, signs: () => signs, requests: () => urls, consoleLines: () => lines,
  };
}
export const cspViolations = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);

// ------------------------------------------------------------------------------------------------------------------ the database
export const statusOf = async (db: Db, valueId: string): Promise<string> => (await db.rows(`select verification_status from public.lab_values where id = '${valueId}'`))[0]![0]!;
/** One value, the columns a spec compares: status, verified_by, verified_at set, raw_text, origin, value_original, unit_original, value_normalised, marker_code. */
export const valueRow = async (db: Db, valueId: string) => {
  const r = (await db.rows(`select verification_status, coalesce(verified_by::text, ''), (verified_at is not null)::text, raw_text, origin, coalesce(value_original, ''), coalesce(unit_original, ''), coalesce(value_normalised::text, ''), coalesce(marker_code, '') from public.lab_values where id = '${valueId}'`))[0]!;
  return { status: r[0]!, verifiedBy: r[1]!, verifiedAtSet: r[2] === 'true', rawText: r[3]!, origin: r[4]!, valueOriginal: r[5]!, unitOriginal: r[6]!, valueNormalised: r[7]!, markerCode: r[8]! };
};
/** The `edit` and `confirm` entries of one report (ids and words only), sorted (one statement writes both with one time). */
export const entries = async (db: Db, documentId: string): Promise<string[]> => (await db.rows(`select action from public.activity_log where document_id = '${documentId}' and action in ('confirm', 'edit') order by action`)).map((r) => r[0]!);
/** Everything the person's pending rows say, as the service role sees it: counts by status for one profile. */
export async function countsByStatus(db: Db, profile: string): Promise<Record<string, number>> {
  const rows = await db.rows(`select verification_status, count(*) from public.lab_values where profile_id = '${profile}' group by 1`);
  return Object.fromEntries(rows.map((r) => [r[0]!, Number(r[1])]));
}
/** Burns the account's hourly edit and confirm allowance (600), as the server counts it (S5-A10). */
export const burnEditsSql = (userId: string) => `select count(*) from generate_series(1, 600) g where public.rate_limit_hit(sha256(convert_to('doc_edit:' || '${userId}', 'UTF8')), 600, 3600)`;

// ------------------------------------------------------------------------------------------------------------------ the page, in numbers
/** Aspect ratio of the cut picture's own pixels (width over height). */
export const naturalRatio = (img: Locator): Promise<number> => img.evaluate((e) => (e as HTMLImageElement).naturalWidth / (e as HTMLImageElement).naturalHeight);
export const srcOf = (img: Locator): Promise<string> => img.evaluate((e) => (e as HTMLImageElement).currentSrc || (e as HTMLImageElement).src);
/** The element with this id, or something inside it, has focus. */
export const hasFocusIn = (loc: Locator): Promise<boolean> => loc.evaluate((e) => e === document.activeElement || e.contains(document.activeElement));
/** Presses Tab until the focus is in the element with this id, at most `max` times; returns how many presses it took (or -1). */
export async function tabsTo(page: Page, id: string, max = 30): Promise<number> {
  for (let i = 1; i <= max; i++) { await page.keyboard.press('Tab'); if (await hasFocusIn(T(page, id))) return i; }
  return -1;
}
export { expect };
