// S5-B9 helpers (qa-lead, new file): open the Reports tab, seed reports for a family from e2e/support/seed-s5b.ts, read the rows. Plan: docs/testing/s5/S5-B9.md. Ids are the contract's (docs/design/contracts/S5-B9.md).
import { expect, type Page } from '@playwright/test';
import type { Db } from '../../support/seed.ts';
import { reportId, reportSql, reportActivitySql, yearsSeed, manySql, type ReportSeed } from '../../support/reports-seed.ts';
import type { Family, Member } from './family.ts';

export { reportId, reportSql, reportActivitySql, yearsSeed, manySql };
export type { ReportSeed };
const lit = (id: string) => `'${id}'`;

/** Opens the Reports tab the way a person does (the nav button `nav-reports`), then waits for the list to settle: title, loading gone, exactly one content id. */
export async function openReports(page: Page): Promise<void> {
  await page.getByTestId('nav-reports').click();
  await settled(page);
}
/** Waits for DF-1 as the contract's readiness table says: `reports-title`, `reports-loading` detached, one of list, empty, error, offline. Returns which. */
export async function settled(page: Page): Promise<'list' | 'empty' | 'error' | 'offline'> {
  await expect(page.getByTestId('reports-title')).toBeVisible();
  await expect(page.getByTestId('reports-loading')).toHaveCount(0);
  const ids = ['list', 'empty', 'error', 'offline'] as const;
  let which: (typeof ids)[number] | null = null;
  await expect.poll(async () => {
    const present: (typeof ids)[number][] = [];
    for (const i of ids) if ((await page.getByTestId(`reports-${i}`).count()) > 0) present.push(i);
    which = present[0] ?? null;
    return present.length;
  }, { message: 'exactly one of reports-list, reports-empty, reports-error, reports-offline' }).toBe(1);
  return which!;
}
/** The person's seeded reports (yearsSeed) for `member`, uploaded by `uploader`. */
export async function seedYears(db: Db, member: Member, uploader: Member | null = member): Promise<void> {
  await db.exec(yearsSeed(lit(member.profileId), uploader ? lit(uploader.userId) : null).map(reportSql).join('\n'));
  await db.exec('delete from public.activity_log;');
}
export async function seedMany(db: Db, member: Member): Promise<void> {
  await db.exec(manySql(lit(member.profileId), lit(member.userId)));
  await db.exec('delete from public.activity_log;');
}
export const groupOrder = (page: Page) => page.locator('[data-testid^="reports-year-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('reports-year-', '')));
export const rowOrder = (page: Page) => page.locator('[data-testid^="reports-row-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!).filter((t) => /^reports-row-[0-9a-f-]{36}$/.test(t)).map((t) => t.replace('reports-row-', '')));
/** Every request URL and body the page sends to the API, for the "no value text in a URL" checks. */
export function watchApi(page: Page): { urls: () => string[]; bodies: () => string[] } {
  const urls: string[] = []; const bodies: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/rest/v1/') || r.url().includes('/functions/v1/')) { urls.push(r.url()); const b = r.postData(); if (b) bodies.push(b); } });
  return { urls: () => [...urls], bodies: () => [...bodies] };
}
export type { Family };
