// Playwright helpers for the S5-B7 Trends specs (qa-lead, 22 Dec 2026). NEW file; the protected helpers are used, never edited. Ids and words: docs/design/contracts/S5-B7.md. Plan: docs/testing/s5/S5-B7.md.
// Everything is synthetic. The values come from e2e/support/seed-s5b.ts (`mainTrendData` and the others), so a number is typed once. Waits are on state (an id appears, a count settles), never on time.
//
// ASSUMED, NOT IN THE CONTRACT (one place to change; raised to the team lead in the report):
//   - the way to the Trends tab on the web: `nav-trends` in the Standard frame (the Standard frame has Home and More only today), `calm-tab-trends` in Calm (exists), else the path /trends.
//   - `<testKey>` of `trends-row-<testKey>` and `trend-add-row-<testKey>` and `<seriesKey>` of `trend-legend-<n>-<seriesKey>` are the dictionary's marker code (`LDL_C`): `keyOf` below is the one place.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { mainTrendData, otherTrendData, readTrendDocs, trendDataSql, trendId, waitingTrendData, NS, type SeedValue } from '../../support/seed-trends-data.ts';
import { addManagedAdult, OLD_DOB, seedFamily, type Family, type Role } from './family.ts';
import type { Db } from '../../support/seed.ts';
import { toPoints } from './new-look.ts';

/** The series limit, read from the one place it is written (packages/core/src/insights/chart-config.json). */
export const maxSeries = (): number => (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/core/src/insights/chart-config.json'), 'utf8')) as { maxSeries: number }).maxSeries;
export const keyOf = (markerCode: string): string => markerCode;

export const NAMES = { other: 'Xavier Xtra', waiting: 'Wanda Waiting', readsOnly: 'Rhea Reports', empty: 'Esha Empty' } as const;
export interface World { fam: Family; main: string; mainName: string; other: string; waiting: string; readsOnly: string; empty: string; mainUserId: string }

/** The owner's own person ("Olive Owner") holds the lipid history 2014 to 2026; four managed people hold the other cases (values of their own, only waiting values, a report with no values, nothing). */
export async function seedTrendsWorld(db: Db, roles: Array<Exclude<Role, 'owner'>> = ['member', 'viewer'], o: { people?: boolean } = {}): Promise<World> {
  const fam = await seedFamily(db, roles);
  const uploader = fam.owner.userId;
  const main = fam.owner.profileId;
  await db.exec(trendDataSql(mainTrendData(), { profile: main, uploader, ns: NS.main }));
  let other = ''; let waiting = ''; let readsOnly = ''; let empty = '';
  if (o.people !== false) {
    other = await addManagedAdult(db, fam, { name: NAMES.other, dob: OLD_DOB, relationship: 'grandparent' });
    waiting = await addManagedAdult(db, fam, { name: NAMES.waiting, dob: OLD_DOB, relationship: 'grandparent' });
    readsOnly = await addManagedAdult(db, fam, { name: NAMES.readsOnly, dob: OLD_DOB, relationship: 'grandparent' });
    empty = await addManagedAdult(db, fam, { name: NAMES.empty, dob: OLD_DOB, relationship: 'grandparent' });
    await db.exec(trendDataSql(otherTrendData(), { profile: other, uploader, ns: NS.other }));
    await db.exec(trendDataSql(waitingTrendData(), { profile: waiting, uploader, ns: NS.waiting }));
    await db.exec(trendDataSql({ docs: readTrendDocs(), values: [] }, { profile: readsOnly, uploader, ns: NS.reportsOnly }));
  }
  return { fam, main, mainName: fam.owner.name, other, waiting, readsOnly, empty, mainUserId: uploader };
}

// ------------------------------------------------------------------------------------------------------------------------------------ expectations from the seed
export interface Expected { id: string; date: string; marker: string; text: string; unit: string; status: 'high' | 'low' | 'in_range' | 'no_range'; hollow: boolean; badge: boolean; kind: string; deleted: boolean; unverified: boolean }
const kindOf = { high: 'triangle-up', low: 'triangle-down', in_range: 'circle', no_range: 'diamond' } as const;
/** The status of a seeded value as the chart shows it: the printed flag, else the printed range, else no range (the rule of S5-B6; the seed's flags agree with its ranges). */
export const statusOfSeed = (v: SeedValue): Expected['status'] => (v.flag === 'H' ? 'high' : v.flag === 'L' ? 'low' : v.low === null && v.high === null ? 'no_range' : 'in_range');
/** The points the chart must draw for a marker: confirmed and auto_accepted only (pending never), by date then id. */
export function expectedPoints(data: { values: SeedValue[] }, ns: number, marker: string): Expected[] {
  return data.values.map((v, i) => ({ v, id: trendId('v', ns * 1000 + i + 1) })).filter(({ v }) => v.marker === marker && v.status !== 'pending')
    .sort((a, b) => (a.v.date < b.v.date ? -1 : a.v.date > b.v.date ? 1 : a.id < b.id ? -1 : 1))
    .map(({ v, id }) => { const status = statusOfSeed(v); return { id, date: v.date, marker, text: v.original, unit: v.unitNorm, status, hollow: v.status === 'auto_accepted', badge: v.sourceDeleted === true, kind: kindOf[status], deleted: v.sourceDeleted === true, unverified: v.status === 'auto_accepted' }; });
}
export const mainPoints = (marker: string) => expectedPoints(mainTrendData(), NS.main, marker);
export const otherPoints = (marker: string) => expectedPoints(otherTrendData(), NS.other, marker);
/** The ids of seeded values of one person, in the order of `values`, by key. */
export const idOfKey = (data: { values: SeedValue[] }, ns: number, key: string): string => trendId('v', ns * 1000 + data.values.findIndex((v) => v.key === key) + 1);

// ------------------------------------------------------------------------------------------------------------------------------------ the tab
export const T = (page: Page, id: string): Locator => page.getByTestId(id);
/** Opens the Trends tab and waits for the tab itself (its content readiness is `expectTabState`). */
export async function openTrends(page: Page): Promise<void> {
  const std = page.getByTestId('nav-trends'); const calm = page.getByTestId('calm-tab-trends');
  if (await std.count()) await std.click();
  else if (await calm.count()) await calm.click();
  else await page.goto('/trends');
  await expect(page.getByTestId('trends-title')).toBeVisible();
}
export type TabState = 'content' | 'waiting' | 'empty' | 'empty-read' | 'error' | 'offline';
/** Waits until `trends-loading` has gone and then reads which readiness id is on the page. The contract allows exactly one of the exclusive states, or the content (list or presets). */
export async function expectTabState(page: Page, want: TabState): Promise<void> {
  await expect(page.getByTestId('trends-title')).toBeVisible();
  await expect(page.getByTestId('trends-loading')).toHaveCount(0);
  const ids: Record<TabState, string> = { content: 'trends-list', waiting: 'trends-waiting', empty: 'trends-empty', 'empty-read': 'trends-empty-read', error: 'trends-error', offline: 'trends-offline' };
  if (want === 'content') {
    await expect(page.locator('[data-testid="trends-list"], [data-testid="trends-presets"], [data-testid="trends-more"]').first()).toBeVisible();
    for (const id of ['trends-waiting', 'trends-empty', 'trends-empty-read', 'trends-error', 'trends-offline']) await expect(page.getByTestId(id), `${id} must not show with content`).toHaveCount(0);
  } else {
    await expect(page.getByTestId(ids[want])).toBeVisible();
    for (const [k, id] of Object.entries(ids)) if (k !== 'content' && k !== want) await expect(page.getByTestId(id), `${id} must not show with ${ids[want]}`).toHaveCount(0);
    await expect(page.getByTestId('trends-list')).toHaveCount(0);
  }
}
/** Opens the chart of one test from its row (Standard: the list; Calm: More tests). */
export async function openTest(page: Page, markerCode: string): Promise<void> {
  const row = page.getByTestId(`trends-row-${keyOf(markerCode)}`);
  if (!(await row.count())) { const more = page.getByTestId('trends-more'); if (await more.count()) { await more.click(); await expect(page.getByTestId('trends-list')).toBeVisible(); } }
  await page.getByTestId(`trends-row-${keyOf(markerCode)}`).click();
  await chartReady(page, 1);
}
export async function openPreset(page: Page, key: 'cholesterol' | 'sugar' | 'thyroid' | 'kidney'): Promise<void> {
  await page.getByTestId(`trends-preset-${key}`).click();
  await chartReady(page, 1);
}
/** `trend-chart-<n>` is rendered only when its points are placed; the loading marker is gone. */
export async function chartReady(page: Page, n = 1): Promise<void> {
  await expect(page.getByTestId('trend-title')).toBeVisible();
  await expect(page.getByTestId('trend-loading')).toHaveCount(0);
  await toPoints(page); // STORY-133: one test in Standard is its newest result, a chart and the list of its results
  await expect(page.getByTestId(`trend-chart-${n}`)).toBeVisible();
  await expect(page.getByTestId(`trend-summary-${n}`)).toBeAttached();
}

// ------------------------------------------------------------------------------------------------------------------------------------ the chart
export const chart = (page: Page, n = 1): Locator => page.getByTestId(`trend-chart-${n}`);
export const pointLocs = (page: Page, n = 1): Locator => chart(page, n).locator('[data-testid^="trend-point-"]');
export const point = (page: Page, id: string): Locator => page.getByTestId(`trend-point-${id}`);
export async function pointIds(page: Page, n = 1): Promise<string[]> {
  return pointLocs(page, n).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('trend-point-', '')));
}
/** The words of a point's hidden shape text: `["triangle-up","solid"]`, plus `badge`. */
export async function shapeOf(page: Page, id: string): Promise<string[]> {
  const t = await page.getByTestId(`trend-shape-${id}`).textContent();
  return (t ?? '').toLowerCase().split(/[\s,]+/).filter(Boolean).sort();
}
/** The labelled years of a chart, left to right: every leaf element of the chart whose whole text is four digits (the contract names no id for the axis labels: ASSUMED to be drawn as text inside `trend-chart-<n>`). */
export const yearLabels = (page: Page, n = 1): Promise<number[]> =>
  chart(page, n).evaluate((root) => Array.from(root.querySelectorAll('*')).filter((e) => e.children.length === 0 && /^(19|20)\d\d$/.test((e.textContent ?? '').trim()))
    .map((e) => ({ y: Number((e.textContent ?? '').trim()), x: e.getBoundingClientRect().left })).sort((a, b) => a.x - b.x).map((e) => e.y));
export const legendEntries = (page: Page, n = 1): Locator => page.getByTestId(`trend-legend-${n}`).locator('[data-testid^="trend-legend-' + n + '-"]');
/** The contract's point sentence at the end of an accessible name that may start with the test name. */
export const SENTENCE = /(\d{1,2} [A-Z][a-z]{2} \d{4}), ([0-9.,]+) ([a-z][a-z ]*?), (High|Low|In range|No range on report)(, report range (?:under|over)? ?[0-9.]+(?: to [0-9.]+)?(?: [A-Za-z%µ/]+ as printed(?:, about [0-9.]+(?: to [0-9.]+)? [A-Za-z%µ/]+)?)?)?(, unverified)?(, source deleted)?$/;
export const sentenceOf = (name: string): RegExpMatchArray => {
  const m = SENTENCE.exec(name);
  if (!m) throw new Error(`not a point sentence: ${name.replace(/[0-9]/g, '#')}`);
  return m;
};
export async function accessibleNameOf(loc: Locator): Promise<string> {
  // Playwright reads the accessible name the browser computes (aria-label, aria-labelledby or content)
  const name = await loc.evaluate((el) => (el as HTMLElement).getAttribute('aria-label') ?? (el.getAttribute('aria-labelledby') ? el.getAttribute('aria-labelledby')!.split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? '').join(' ') : (el.textContent ?? '')));
  return name.replace(/\s+/g, ' ').trim();
}
/** Opens the point's details with the keyboard-free route: a click on the marker (or its stack when the date holds several). */
export async function openDetails(page: Page, pointId: string): Promise<void> {
  await point(page, pointId).click();
  await expect(page.getByTestId('trend-details')).toBeVisible();
  await expect(page.getByTestId(`trend-detail-${pointId}`)).toBeVisible();
}
export async function closeDetails(page: Page): Promise<void> {
  await page.getByTestId('trend-details-close').click();
  await expect(page.getByTestId('trend-details')).toHaveCount(0);
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-03-14' as the app writes dates: "14 Mar 2026". */
export const dmy = (d: string): string => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const words = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
export const textOf = async (loc: Locator): Promise<string> => words(await loc.innerText());

// ------------------------------------------------------------------------------------------------------------------------------------ traffic, storage, console
export interface Traffic { requests: Array<{ method: string; url: string; postData: string | null }>; violations: () => Promise<string[]>; consoleTexts: string[] }
/** Records every request of the page and every `securitypolicyviolation` and console line from now on. Call before the first navigation. */
export async function watchTraffic(page: Page): Promise<Traffic> {
  const requests: Traffic['requests'] = []; const consoleTexts: string[] = [];
  page.on('request', (r) => requests.push({ method: r.method(), url: r.url(), postData: r.postData() }));
  page.on('console', (m) => consoleTexts.push(m.text()));
  page.on('pageerror', (e) => consoleTexts.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations: string[] };
    w.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => w.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  return { requests, consoleTexts, violations: () => page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []) };
}
export const apiOrigin = (): string => new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
/** Requests to the data origin that touch chart data or lab values. */
export const dataRequests = (t: Traffic) => t.requests.filter((r) => { const u = new URL(r.url); return u.origin === apiOrigin() && (u.pathname.includes('chart_values') || u.pathname.includes('lab_values')); });

/** The set of keys of everything the page keeps in the browser (the four storages and cookies) plus the values: nothing about the person may appear there. */
export async function storageDump(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const dump = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).sort();
    const idb = 'databases' in indexedDB ? await indexedDB.databases() : [];
    const cacheNames = 'caches' in window ? await caches.keys() : [];
    return JSON.stringify({ local: dump(localStorage), session: dump(sessionStorage), idb: idb.map((d) => d.name), cacheNames, cookie: document.cookie, href: location.href, title: document.title });
  });
}

// ------------------------------------------------------------------------------------------------------------------------------------ accessibility
export const VIEWPORTS = [{ name: '360', width: 360, height: 740 }, { name: '768', width: 768, height: 1024 }, { name: '1280', width: 1280, height: 800 }] as const;
export async function expectNoAxe(page: Page, label: string): Promise<void> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), `axe on ${label}`).toEqual([]);
}
export async function expectBox(loc: Locator, min: number, label: string): Promise<void> {
  const b = await loc.boundingBox();
  expect(b, `${label} has a box`).not.toBeNull();
  expect(Math.round(b!.width), `${label} width`).toBeGreaterThanOrEqual(min);
  expect(Math.round(b!.height), `${label} height`).toBeGreaterThanOrEqual(min);
}
/** True when the page scrolls sideways (the chart scrolls inside its own region, the page never does). */
export const pageOverflowsX = (page: Page): Promise<boolean> => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
/** The element with this test id (or inside it) has focus. */
export const hasFocus = (page: Page, testId: string): Promise<boolean> => page.evaluate((id) => !!document.activeElement?.closest(`[data-testid="${id}"]`), testId);
/** The `data-testid` of the focused element, or ''. */
export const focusedId = (page: Page): Promise<string> => page.evaluate(() => (document.activeElement as HTMLElement | null)?.closest('[data-testid]')?.getAttribute('data-testid') ?? '');
/** Live regions that contain this element or are it, nearest first (used to prove there is one outer live region). */
export const liveAncestors = (loc: Locator): Promise<string[]> =>
  loc.evaluate((el) => { const out: string[] = []; for (let e: Element | null = el; e; e = e.parentElement) { const r = e.getAttribute('role'); const l = e.getAttribute('aria-live'); if (r === 'status' || r === 'alert' || r === 'log' || (l && l !== 'off')) out.push(`${e.tagName.toLowerCase()}[${e.getAttribute('data-testid') ?? ''}]`); } return out; });
