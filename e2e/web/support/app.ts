// Playwright helpers for the slice 2 specs (STORY-085, 067, 091). The web app's Google step is replaced, in a test build only
// (VITE_E2E_STANDIN=1, SLICE2_ACCEPTANCE.md section 7), by `window.__FHR_E2E_GOOGLE__.getIdToken(hashedNonce)` (the app passes sha256hex of its raw nonce, as it does to Google): this file defines it as
// a bridge to the stand-in provider running in Node (exposeFunction is not subject to the page's CSP). It resolves to an ID
// token, or rejects with an Error whose message is `cancelled` when the stand-in's current identity is `cancel`.
// The database is reached through psql with SUPABASE_DB_URL; every spec shares one database, so web-e2e runs with one worker.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { DB_URL, STANDIN_URL, requireEnv } from '../../support/flow.ts';
import { psqlDb, type Db } from '../../support/seed.ts';

export const db = (): Db => psqlDb(DB_URL);
export { requireEnv };

export async function setIdentity(name: string): Promise<void> {
  const r = await fetch(`${STANDIN_URL}/__identity`, { method: 'POST', body: JSON.stringify({ name }) });
  if (!r.ok) throw new Error(`stand-in refused identity ${name}`);
}

/** Installs the stand-in bridge. Returns a counter of how many times the app asked "Google" for a token. */
export async function installStandIn(page: Page): Promise<{ calls: () => number }> {
  let calls = 0;
  await page.exposeFunction('__fhrE2eMint', async (nonce: string) => {
    calls++;
    const r = await fetch(`${STANDIN_URL}/token?nonce=${encodeURIComponent(nonce ?? '')}`);
    if (!r.ok) throw new Error('cancelled');
    return ((await r.json()) as { id_token: string }).id_token;
  });
  await page.addInitScript(() => {
    (window as unknown as { __FHR_E2E_GOOGLE__: unknown }).__FHR_E2E_GOOGLE__ = {
      getIdToken: (nonce: string) => (window as unknown as { __fhrE2eMint(n: string): Promise<string> }).__fhrE2eMint(nonce),
    };
  });
  return { calls: () => calls };
}

export async function expectNoAxeViolations(page: Page, label: string): Promise<void> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  // Rule id and selector only, never page text (STORY-076 AC5).
  expect(r.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), `axe on ${label}`).toEqual([]);
}

export const inviteUrl = (token: string) => `/join#t=${token}`;

/** STORY-100 FS-1 "About you": the first screen after joining. The name is prefilled by the app; this types a date of birth of an adult (default 12 3 1980)
 *  and presses Continue. With `keyboard: true` it uses focus and Enter only (the keyboard-only spec). Test ids: SLICE3_ACCEPTANCE.md section 6. */
export async function completeAboutYou(page: Page, o: { day?: string; month?: string; year?: string; keyboard?: boolean } = {}): Promise<void> {
  await expect(page.getByTestId('about-you-title')).toBeVisible();
  const parts: Array<[string, string]> = [['about-day', o.day ?? '12'], ['about-month', o.month ?? '3'], ['about-year', o.year ?? '1980']];
  for (const [id, value] of parts) {
    const box = page.getByTestId(id);
    if (o.keyboard) await box.focus();
    await box.fill(value);
  }
  const go = page.getByTestId('about-continue');
  await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  if (o.keyboard) { await go.focus(); await page.keyboard.press('Enter'); } else await go.click();
}
