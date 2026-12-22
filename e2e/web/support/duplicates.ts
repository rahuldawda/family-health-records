// S5-A9 web e2e helpers (qa-lead): a recorder of every request of the page (method, URL, headers, body), the hashes the page sent to the duplicate check (read from that request's body, never typed or computed here),
// a sweep of everything the page keeps (the four storages, the address, the history state, the title, the console), the first save of a fixture (so that a second upload of the same file has a match), and the numbers
// the specs compare (documents, activity entries). Words come from the English catalogue (e2e/web/support/suggestions.ts). Synthetic data only; a failure message names the place, never a hash.
import { expect, type Page, type Request } from '@playwright/test';
import { colorLight } from '../../../packages/ui/src/tokens.ts';
import { db } from './app.ts';
import { browserStorage, startUpload } from './upload.ts';

export const HEX64 = /[0-9a-f]{64}/i;
export interface Rec { method: string; url: string; headers: Record<string, string>; body: string }
const isRpc = (u: string) => u.includes('/rest/v1/rpc/find_duplicate_documents');
const isCreate = (u: string) => u.includes('/functions/v1/create-upload');

/** Records every request of the page and every console message. Call before the first navigation. */
export function record(page: Page) {
  const reqs: Rec[] = []; const consoles: string[] = [];
  page.on('request', (r: Request) => { reqs.push({ method: r.method(), url: r.url(), headers: r.headers(), body: r.postData() ?? '' }); });
  page.on('console', (m) => { consoles.push(m.text()); });
  page.on('pageerror', (e) => { consoles.push(String(e.message)); });
  return {
    all: () => reqs, mark: () => reqs.length, since: (n: number) => reqs.slice(n), consoles: () => consoles,
    rpc: (from = 0) => reqs.slice(from).filter((r) => isRpc(r.url)), creates: (from = 0) => reqs.slice(from).filter((r) => isCreate(r.url)),
    puts: (from = 0) => reqs.slice(from).filter((r) => r.method === 'PUT'), completes: (from = 0) => reqs.slice(from).filter((r) => r.url.includes('/functions/v1/complete-upload')),
  };
}
export type Recorder = ReturnType<typeof record>;

/** The two hashes the page sent to the duplicate check, read from the body of that request (the last one, or the one after `from`). */
export function hashesSent(rec: Recorder, from = 0): string[] {
  const r = rec.rpc(from).at(-1); if (!r) return [];
  const j = JSON.parse(r.body) as { p_hashes?: unknown }; return Array.isArray(j.p_hashes) ? j.p_hashes.filter((h): h is string => typeof h === 'string') : [];
}

/** Everything the page keeps or shows as an address, as named places. */
export async function keptPlaces(page: Page): Promise<Record<string, string>> {
  const storage = await browserStorage(page);
  const bits = await page.evaluate(() => ({ href: location.href, hash: location.hash, search: location.search, state: JSON.stringify(history.state ?? null), title: document.title, referrer: document.referrer }));
  return { storage, ...bits };
}
/** Fails (naming the place, never the value) when any of the hashes is in a place the page keeps, or a request URL, or a console message, or a request that is not the duplicate check or create-upload. */
export async function expectNoLeak(page: Page, rec: Recorder, hashes: string[], label: string): Promise<void> {
  expect(hashes.length, `${label}: the hashes to look for were read from the check's request`).toBeGreaterThan(0);
  const places = await keptPlaces(page);
  for (const [place, text] of Object.entries(places)) for (const h of hashes) expect(text.includes(h), `${label}: a hash is in ${place}`).toBe(false);
  for (const r of rec.all()) {
    const where = isRpc(r.url) ? 'the duplicate check' : isCreate(r.url) ? 'create-upload' : `a ${r.method} request`;
    // a presigned storage URL carries a SigV4 signature, which is 64 hex characters and is not a file hash: for that URL only the known hashes are looked for
    const presigned = /x-amz-signature=/i.test(r.url);
    if (!presigned) expect(HEX64.test(r.url), `${label}: a 64-hex string is in the URL of ${where}`).toBe(false);
    for (const h of hashes) expect(r.url.includes(h), `${label}: a hash is in the URL of ${where}`).toBe(false);
    expect(HEX64.test(JSON.stringify(r.headers)), `${label}: a 64-hex string is in a header of ${where}`).toBe(false);
    if (!isRpc(r.url) && !isCreate(r.url)) for (const h of hashes) expect(r.body.includes(h), `${label}: a hash is in the body of ${where}`).toBe(false);
  }
  for (const c of rec.consoles()) for (const h of hashes) expect(c.includes(h), `${label}: a hash is in the console`).toBe(false);
}
/** The leak sweep itself must fail when a hash is planted: used as a self-test by the privacy spec. */
export async function plantAndSweep(page: Page, rec: Recorder, hash: string): Promise<boolean> {
  await page.evaluate((h) => { localStorage.setItem('planted', h); }, hash);
  try { await expectNoLeak(page, rec, [hash], 'self-test'); return false; } catch { return true; } finally { await page.evaluate(() => { localStorage.removeItem('planted'); }); }
}

/** The documents of the database, as numbers the specs compare. */
export const documentCount = async (profileId?: string): Promise<number> => Number((await db().rows(`select count(*) from public.documents ${profileId ? `where profile_id = '${profileId}'` : ''}`))[0]![0]);
export const activityCount = async (): Promise<number> => Number((await db().rows('select count(*) from public.activity_log'))[0]![0]);
export async function documentsOf(profileId: string): Promise<{ id: string; sha: string; source: string; status: string; docDate: string; deletedAt: string }[]> {
  return (await db().rows(`select id::text, sha256, source_sha256, status, coalesce(doc_date::text, ''), coalesce(deleted_at::text, '') from public.documents where profile_id = '${profileId}' order by created_at`))
    .map((r) => ({ id: r[0]!, sha: r[1]!, source: r[2]!, status: r[3]!, docDate: r[4]!, deletedAt: r[5]! }));
}

/** Picks the file for the person and saves it with Save report (no warning is expected the first time); ends back on the starting screen. */
export async function saveFirst(page: Page, file: string, personId: string): Promise<void> {
  expect(await startUpload(page, file, personId)).toBe('review');
  await expect(page.getByTestId('upload-repeat')).toHaveCount(0);
  const save = page.getByTestId('upload-save'); await expect(save).not.toHaveAttribute('aria-disabled', 'true'); await save.click();
  await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 }); await page.getByTestId('upload-done').click();
  await expect(page.getByTestId('upload-saved')).toHaveCount(0);
}
/** Starts the same upload again and waits for UP-7 (the check has finished or failed by then: the title and the warning are in the same render). */
export async function again(page: Page, file: string, personId: string): Promise<void> {
  expect(await startUpload(page, file, personId)).toBe('review'); await expect(page.getByTestId('upload-review-title')).toBeVisible();
}

/** 'D Mon YYYY' as the date formatter writes it in English (en-IN), from 'YYYY-MM-DD'. */
export const dMonY = (iso: string): string => { const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const [y, mo, d] = iso.split('-'); return `${Number(d)} ${m[Number(mo) - 1]} ${y}`; };
/** '#E9E6E0' as 'rgb(233, 230, 224)', the way a browser computes a colour. */
export const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
export const TOKEN = { surfaceContainerHigh: colorLight.surfaceContainerHigh, outline: colorLight.outline, errorContainer: colorLight.errorContainer };

/** What is on screen of the warning: ids present, in DOM order. */
export const warningIds = (page: Page): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll('[data-testid^="upload-repeat"], [data-testid="upload-save"], [data-testid="upload-save-reason"], [data-testid="upload-cancel"]')].map((e) => e.getAttribute('data-testid')!));

/** Records, from the first moment, whether the warning is in the page when the review title first appears, and every later change of the warning's presence (a MutationObserver; no timer). Call before the first navigation. */
export async function watchWarning(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __rep: { titleSeen: boolean; repeatAtTitle: boolean | null; later: string[]; last: boolean } };
    w.__rep = { titleSeen: false, repeatAtTitle: null, later: [], last: false };
    const look = () => {
      const title = !!document.querySelector('[data-testid="upload-review-title"]'); const rep = !!document.querySelector('[data-testid="upload-repeat"],[data-testid="upload-repeat-checking"]');
      if (title && !w.__rep.titleSeen) { w.__rep.titleSeen = true; w.__rep.repeatAtTitle = rep; w.__rep.last = rep; return; }
      if (!title) { w.__rep.titleSeen = false; w.__rep.last = false; return; }
      if (rep !== w.__rep.last) { w.__rep.later.push(rep ? 'appeared' : 'went'); w.__rep.last = rep; }
    };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true });
  });
}
export const watched = (page: Page) => page.evaluate(() => (window as unknown as { __rep: { titleSeen: boolean; repeatAtTitle: boolean | null; later: string[] } }).__rep);
