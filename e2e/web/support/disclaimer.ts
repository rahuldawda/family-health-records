// Playwright helpers for STORY-090 (qa-lead, S5-B5). NEW file; the protected helpers are used, never edited. Ids: docs/design/contracts/S5-B5.md. Synthetic people only.
// HARNESS NOTE for the builder: once the gate exists, every account the existing specs sign in with meets "Please read" unless it already has a `disclaimer` record for the current version. The harness seeds
// (e2e/web/support/family.ts `seedFamily`, e2e/support/seed.ts) are protected: the PR carries an amend script that gives every seeded account the current acknowledgement (see `acknowledgeSql` below for the row).
import { openSettingsByMore } from './settings.ts';
import { expect, type Page } from '@playwright/test';
import { CONSENT_VERSIONS } from '../../../packages/core/src/consent-versions.ts';
import type { Db } from '../../support/seed.ts';
import type { Family, Role } from './family.ts';

export const KEY = 'fhr.disclaimerAck';
export const currentVersion = (): string => (CONSENT_VERSIONS as Record<string, string>).disclaimer!;
/** Publishes a disclaimer text version (the migration publishes the real one; tests may add an older or newer one). */
export const publishSql = (version: string, ageSeconds = 0) =>
  `insert into public.consent_text_versions (kind, text_version, published_at) values ('disclaimer', '${version}', now() - interval '${ageSeconds} seconds') on conflict do nothing;`;
/** The row `record_my_disclaimer_ack` writes (kind disclaimer, capacity self, method button), for seeding an account that has already read it. */
export const acknowledgeSql = (userId: string, version = currentVersion()) =>
  `${publishSql(version)} insert into public.consent_records (account_id, kind, capacity, text_version, method) values ('${userId}', 'disclaimer', 'self', '${version}', 'button');`;
export const clearAckSql = (userId: string) => `delete from public.consent_records where account_id = '${userId}' and kind = 'disclaimer'`;
export const ackRows = async (db: Db, userId: string): Promise<Array<{ version: string; grantedAt: string }>> =>
  (await db.rows(`select text_version, granted_at::text from public.consent_records where account_id = '${userId}' and kind = 'disclaimer' order by granted_at`)).map((r) => ({ version: r[0]!, grantedAt: r[1]! }));

/** A family where everyone has read the text except `who` (their record is removed). */
export async function allAcknowledgedExcept(db: Db, f: Family, who: Role[]): Promise<void> {
  for (const m of Object.values(f.members)) {
    if (!m) continue;
    await db.exec(clearAckSql(m.userId));
    if (!who.includes(m.role)) await db.exec(acknowledgeSql(m.userId));
  }
}
/** Starts recording, before the first navigation, whether the step ever appears (so a flash of "Please read" is caught). */
export async function watchStep(page: Page): Promise<() => Promise<{ step: boolean; home: boolean }>> {
  await page.addInitScript(() => {
    const w = window as unknown as { __step: { step: boolean; home: boolean } };
    w.__step = { step: false, home: false };
    new MutationObserver(() => {
      if (document.querySelector('[data-testid="disclaimer-title"]')) w.__step.step = true;
      if (document.querySelector('[data-testid="home-title"]')) w.__step.home = true;
    }).observe(document, { subtree: true, childList: true });
  });
  return () => page.evaluate(() => (window as unknown as { __step: { step: boolean; home: boolean } }).__step);
}
export async function stepReady(page: Page): Promise<void> {
  await expect(page.getByTestId('disclaimer-title')).toBeVisible();
  await expect(page.getByTestId('disclaimer-understand')).toBeVisible();
}
export const queued = (page: Page): Promise<string | null> => page.evaluate((k) => localStorage.getItem(k), KEY);
/** Settings, the "About and disclaimer" row. ASSUMED ids (as family.ts does): `settings-open` in Calm, else `nav-more` then `more-settings`. */
export async function openSettings(page: Page): Promise<void> {
  const direct = page.getByTestId('settings-open');
  if (await direct.isVisible()) { await direct.click(); return; }
  await openSettingsByMore(page); // STORY-133: in the account of the sidebar, or behind the name on Home
}
