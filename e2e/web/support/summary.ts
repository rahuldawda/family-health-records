// Playwright helpers for the S5-B8 Home summary specs (qa-lead, 22 Dec 2026). NEW file; the protected helpers are used, never edited. Ids and words: docs/design/contracts/S5-B8.md. Plan: docs/testing/s5/S5-B8.md.
// Everything is synthetic (summary-data.ts). Waits are on state (an id appears, a count settles, a request is released), never on time.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import type { Summary, SummaryCard } from '../../../packages/core/src/insights/summary.ts';
import { color, typeCalm, type as typeStd } from '../../../packages/ui/src/tokens.ts';
import type { Db } from '../../support/seed.ts';
import { addManagedAdult, OLD_DOB, seedFamily, type Family, type Role } from './family.ts';
import { DATA, NAMES, NS, dataSql, expectedSummary, readDocs, type NsKey, type SeedData } from './summary-data.ts';

export const T = (page: Page, id: string): Locator => page.getByTestId(id);
export const TRENDS_BUILT = existsSync(resolve(import.meta.dirname, '../../../apps/web/src/trends/TrendsPage.tsx'));

export interface World { fam: Family; main: string; people: Partial<Record<Exclude<NsKey, 'main'> | 'empty', string>> }
/** The owner's own person holds `main`; each name in `with` is a managed adult with its own data. `empty` (no reports) is always there. */
export async function seedSummaryWorld(db: Db, o: { roles?: Array<Exclude<Role, 'owner'>>; with?: Array<Exclude<NsKey, 'main'>> } = {}): Promise<World> {
  const fam = await seedFamily(db, o.roles ?? ['caregiver', 'member', 'viewer']);
  const uploader = fam.owner.userId;
  const main = fam.owner.profileId;
  await db.exec(dataSql(DATA.main(), { profile: main, uploader, ns: NS.main }));
  const people: World['people'] = {};
  for (const k of o.with ?? []) {
    const id = await addManagedAdult(db, fam, { name: NAMES[k], dob: OLD_DOB, relationship: 'grandparent' });
    people[k] = id;
    if (k === 'reportsOnly') await db.exec(dataSql({ docs: readDocs(), values: [] }, { profile: id, uploader, ns: NS.reportsOnly }));
    else await db.exec(dataSql(DATA[k](), { profile: id, uploader, ns: NS[k] }));
  }
  people.empty = await addManagedAdult(db, fam, { name: NAMES.empty, dob: OLD_DOB, relationship: 'grandparent' });
  return { fam, main, people };
}
export const oracle = (key: NsKey): Summary => expectedSummary(key === 'reportsOnly' ? { docs: [], values: [] } : DATA[key](), NS[key]);
export const dataOf = (key: Exclude<NsKey, 'reportsOnly'>): SeedData => DATA[key]();
export const cardsOf = (s: Summary): SummaryCard[] => [...s.outAll, ...s.latestAll];

/** Waits until the Home person is known and the summary has loaded: `summary` present, `summary-loading` gone. Returns which state it settled in. */
export type SummaryState = 'content' | 'waiting' | 'empty' | 'empty-read' | 'error' | 'offline';
const STATE_IDS: Record<SummaryState, string> = { content: 'summary-out', waiting: 'summary-waiting', empty: 'summary-empty', 'empty-read': 'summary-empty-read', error: 'summary-error', offline: 'summary-offline' };
export async function expectSummaryState(page: Page, want: SummaryState): Promise<void> {
  await expect(T(page, 'summary')).toBeVisible();
  await expect(T(page, 'summary-loading')).toHaveCount(0);
  await expect(T(page, STATE_IDS[want])).toBeVisible();
  for (const [k, id] of Object.entries(STATE_IDS)) if (k !== want) await expect(T(page, id), `${id} must not show with ${STATE_IDS[want]}`).toHaveCount(0);
}
export const cardIds = (page: Page, section?: 'summary-out' | 'summary-latest'): Promise<string[]> =>
  (section ? T(page, section) : T(page, 'summary')).locator('[data-testid^="summary-card-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('summary-card-', '')));
export const textOf = async (l: Locator): Promise<string> => (await l.innerText()).replace(/\s+/g, ' ').trim();

/** "14 Jun 2026" from 'YYYY-MM-DD' (the date format of tokens section 9). */
export const shortDate = (iso: string): string => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m! - 1]} ${y}`; };

/** The hex of a colour token as the browser reports it. */
export const rgb = (hex: string): string => { const n = Number.parseInt(hex.replace('#', ''), 16); return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`; };
export const tokenColor = (role: 'statusHigh' | 'statusLow', scheme: 'light' | 'dark' = 'light'): string => rgb(color[scheme][role]);
export const tokenSize = { standard: typeStd, calm: typeCalm } as const;

/** Axe with the contrast rule and the WCAG 2.2 AA tags, on the summary only. Rule ids and selectors only, never page text. */
export async function expectSummaryAxeClean(page: Page, label: string): Promise<void> {
  const r = await new AxeBuilder({ page }).include('[data-testid="summary"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), `axe on ${label}`).toEqual([]);
  const c = await new AxeBuilder({ page }).include('[data-testid="summary"]').withRules(['color-contrast']).analyze();
  expect(c.violations.map((v) => v.id), `color-contrast on ${label}`).toEqual([]);
}

/** Holds every `rpc/chart_values` request after this call until `release()`; the first call lets requests through when `passFirst` is set (the person already shown). */
export async function holdChartReads(page: Page, o: { passFirst?: number } = {}): Promise<{ release: () => void; held: () => number }> {
  let open: () => void = () => {};
  const gate = new Promise<void>((r) => { open = r; });
  let seen = 0; let held = 0;
  await page.route('**/rpc/chart_values', async (route) => {
    seen++;
    if (seen <= (o.passFirst ?? 0)) { await route.continue(); return; }
    held++;
    await gate;
    await route.continue();
  });
  return { release: () => open(), held: () => held };
}
/** Makes the chart read fail with a server error (every request) until the returned function is called. */
export async function failChartReads(page: Page, status = 500): Promise<() => Promise<void>> {
  const handler = (route: import('@playwright/test').Route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ message: 'boom' }) });
  await page.route('**/rpc/chart_values', handler);
  return () => page.unroute('**/rpc/chart_values', handler);
}
/** Makes the chart read fail as if the network were gone (the request is aborted) until the returned function is called. */
export async function dropChartReads(page: Page): Promise<() => Promise<void>> {
  const handler = (route: import('@playwright/test').Route) => route.abort('internetdisconnected');
  await page.route('**/rpc/chart_values', handler);
  return () => page.unroute('**/rpc/chart_values', handler);
}
/** Every request the page makes to the API origin: method and path with query, never a body. */
export function watchApi(page: Page): { requests: () => Array<{ method: string; url: string }> } {
  const seen: Array<{ method: string; url: string }> = [];
  const api = new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
  page.on('request', (r) => { const u = new URL(r.url()); if (u.origin === api) seen.push({ method: r.method(), url: `${u.pathname}${u.search}` }); });
  return { requests: () => [...seen] };
}
