// Playwright helpers for STORY-058 "Whose reports?" (qa-lead, S5-B4). NEW file; the protected helpers are used, never edited. Ids: docs/design/contracts/S5-B4.md. Synthetic people only.
import { randomUUID } from 'node:crypto';
import { expect, type Page, type Request } from '@playwright/test';
import type { Db } from '../../support/seed.ts';
import type { Family } from './family.ts';

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Waits until the person button exists, i.e. the people and the stored choice have loaded (contract section 1), and returns what it is spoken as: "Showing: <name>". On the screen stands the name alone (STORY-122). */
export async function buttonText(page: Page): Promise<string> {
  const b = page.getByTestId('whose-button');
  await expect(b).toBeVisible();
  const spoken = (await b.getAttribute('aria-label')) ?? '';
  await expect(page.getByTestId('whose-name')).toHaveText(spoken.replace(/^Showing: /, ''));
  return spoken;
}
/** The family has settled and there is nothing to choose: the header says the people loaded, and no button exists (contract OPEN-1, accepted). */
export async function expectNoButton(page: Page): Promise<void> {
  await expect(page.locator('[data-loaded-people="true"]')).toHaveCount(1);
  await expect(page.getByTestId('whose-button')).toHaveCount(0);
}
export async function openSheet(page: Page): Promise<void> {
  await page.getByTestId('whose-button').click();
  await expect(page.getByTestId('whose-sheet')).toBeVisible();
  await expect(page.getByTestId('whose-list')).toBeVisible();
}
/** The rows of the open sheet, by profile id, with their text (whitespace collapsed). */
export async function rows(page: Page): Promise<Array<{ id: string; text: string; disabled: boolean }>> {
  return page.locator('[data-testid^="whose-row-"]').evaluateAll((els) =>
    els.map((e) => ({ id: e.getAttribute('data-testid')!.replace('whose-row-', ''), text: (e.textContent ?? '').replace(/\s+/g, ' ').trim(), disabled: e.getAttribute('aria-disabled') === 'true' || (e as HTMLButtonElement).disabled === true })));
}
const isChoiceSave = (r: Request): boolean => r.method() === 'POST' && r.url().includes('/rest/v1/rpc/set_my_person_choice');
/**
 * Picks a person in the open sheet and waits for the sheet to close, the button to show the new name, and the save of the choice to end (answered or failed).
 * The button changes before the save is answered: a test that opened a new address at once could cancel the save and see the earlier person again.
 */
export async function pickPerson(page: Page, profileId: string, name: string): Promise<void> {
  const saveEnded = Promise.race([page.waitForEvent('requestfinished', isChoiceSave), page.waitForEvent('requestfailed', isChoiceSave)]);
  saveEnded.catch(() => undefined); // a failure before the await below is reported there, or by the step that failed first
  await page.getByTestId(`whose-row-${profileId}`).click();
  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
  await expect(page.getByTestId('whose-name')).toContainText(name);
  await saveEnded;
}
/** The consent of a managed adult is withdrawn by the service role (STORY-058 cell 14: the fixture sets `withdrawn_at` directly). */
export async function withdrawManaged(db: Db, profileId: string): Promise<void> {
  await db.exec(`update public.consent_records set withdrawn_at = now() where subject_profile_id = '${profileId}' and kind = 'managed_adult'`);
}
/** A second family with a canary name, to prove nothing of another group reaches the sheet. Returns the profile id. */
export async function addOtherFamily(db: Db, name = 'Other Family Canary'): Promise<string> {
  const g = randomUUID();
  const p = randomUUID();
  await db.exec(`insert into public.groups (id, name) values ('${g}', 'Other test family'); insert into public.profiles (id, group_id, full_name) values ('${p}', '${g}', ${lit(name)});`);
  return p;
}
/** Everything the page keeps about itself in the browser, as one string, for "nothing about the person is kept here" (security note 2.4). */
export async function browserState(page: Page): Promise<{ keys: string[]; blob: string }> {
  return page.evaluate(async () => {
    const dump = (s: Storage) => Array.from({ length: s.length }, (_, i) => s.key(i)!).sort().map((k) => `${k}=${s.getItem(k)}`);
    const idb = 'databases' in indexedDB ? await indexedDB.databases() : [];
    const cacheNames = 'caches' in window ? await caches.keys() : [];
    const local = dump(localStorage);
    const session = dump(sessionStorage);
    const keys = [...local.map((x) => `local:${x.split('=')[0]}`), ...session.map((x) => `session:${x.split('=')[0]}`), ...idb.map((d) => `idb:${d.name}`), ...cacheNames.map((c) => `cache:${c}`), ...document.cookie.split(';').filter(Boolean).map((c) => `cookie:${c.split('=')[0]!.trim()}`)].sort();
    const blob = JSON.stringify({ local, session, idb, cacheNames, cookie: document.cookie, href: location.href, historyState: history.state, title: document.title });
    return { keys, blob };
  });
}
/** Records every text the person button has ever had, from now on, so a flash of the wrong person is visible (contract decision 8). Call before the first navigation. */
export async function recordButtonTexts(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __whoseTexts: string[] }).__whoseTexts = seen;
    const look = () => { const b = document.querySelector('[data-testid="whose-button"]'); const t = b ? `Showing: ${(b.querySelector('[data-testid="whose-name"]')?.textContent ?? '').replace(/\s+/g, ' ').trim()}` : ''; if (t && seen[seen.length - 1] !== t) seen.push(t); };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true });
  });
  return () => page.evaluate(() => (window as unknown as { __whoseTexts: string[] }).__whoseTexts);
}
/** Known read-only POST endpoints: opening the sheet may call them, and they write nothing. */
export const READ_ONLY_POSTS = ['/functions/v1/list-withdrawn-profiles'];
/**
 * Counts real writes to the Supabase origin: every PATCH, PUT and DELETE, and every POST except the known read functions (the set_my_* RPCs are POSTs, so they count).
 * Unlike `watchWrites` of family.ts it does not count the sheet's own read-only POST.
 */
export function watchRealWrites(page: Page): { count: () => number; urls: () => string[] } {
  const seen: string[] = [];
  const api = new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin !== api || u.pathname.startsWith('/auth/v1/token')) return;
    const m = r.method();
    if (['GET', 'HEAD', 'OPTIONS'].includes(m)) return;
    if (m === 'POST' && READ_ONLY_POSTS.includes(u.pathname)) return;
    seen.push(`${m} ${u.pathname}`);
  });
  return { count: () => seen.length, urls: () => [...seen] };
}
export const profileIdOf = (f: Family, role: 'owner' | 'caregiver' | 'member' | 'viewer'): string => {
  const m = f.members[role];
  if (!m) throw new Error(`no ${role} in the seeded family`);
  return m.profileId;
};
