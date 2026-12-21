// STORY-096 AC4 on the web (web-qa): a real render crash in the real build shows the generic message and one code, and prints one line with a code only: no message, stack or health value on the
// screen, in the page, in the address or in the console. Triggered through the E2E-build-only hook window.__FHR_E2E_CRASH__ (docs/testing/s5/S5-0b-e2e.md). Also: a production build has no hook.
// Synthetic values only ("Hemoglobin 13.2 g/dL" is invented). Needs local Supabase and the stand-in for the signed-in cases.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';

declare global { interface Window { __FHR_E2E_CRASH__?: (o?: { message?: string; code?: unknown }) => void } }

const SECRETS = ['Hemoglobin 13.2 g/dL', 'Total Cholesterol 182'];
const GENERIC = 'Something went wrong. Please try again.';

/** Every console message of every type, in order, as text only. */
function listen(page: Page) {
  const lines: string[] = []; const errors: string[] = [];
  page.on('console', (m) => { lines.push(m.text()); });
  page.on('pageerror', (e) => { errors.push(e.name); });
  return { lines, errors };
}
const crash = (page: Page, o: { message?: string; code?: unknown }) => page.evaluate((x) => { const h = window.__FHR_E2E_CRASH__; if (!h) throw new Error('hook missing'); h(x); }, o);

test.describe('STORY-096 AC4 the error boundary in the browser', () => {
  test.beforeEach(async () => { requireEnv(); await seedFamily(db(), []); });

  test('STORY-096 AC4 a render crash shows the generic message and one code, with no message, stack or value anywhere on the page, and the console holds one code-only line', async ({ page }) => {
    const c = listen(page);
    await signInAs(page, 'owner');
    const before = c.lines.length;
    await crash(page, { message: `${SECRETS[0]} at HomeScreen (src/HomeScreen.tsx:42)`, code: SECRETS[1] });
    await expect(page.getByTestId('error-boundary')).toHaveText(GENERIC);
    await expect(page.getByTestId('error-retry')).toHaveText('Try again');
    await expect(page.getByTestId('error-code')).toHaveText('render_error');
    await expect.poll(() => c.lines.length - before, { message: 'the boundary logs one line' }).toBeGreaterThan(0);
    await page.evaluate(() => 0); // a round trip: anything printed alongside has been delivered
    expect(c.lines.slice(before), 'the only thing printed is one code').toEqual(['{"event":"render_failed","errorCode":"render_error"}']);
    expect(c.errors, 'no uncaught error reaches the page').toEqual([]);
    const html = await page.content();
    const text = await page.locator('body').innerText();
    for (const s of SECRETS) { expect(html).not.toContain(s); expect(text).not.toContain(s); expect(page.url()).not.toContain(encodeURIComponent(s)); }
    expect(text, 'no stack, file name or error name on the screen').not.toMatch(/\.(tsx?|jsx?):\d+|\bat \w+ \(|\b\w*Error\b|synthetic crash|HomeScreen/);
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    for (const s of SECRETS) expect(stored).not.toContain(s);
  });

  test('STORY-096 AC4 an error with a code of the registered shape shows and logs that code and nothing else', async ({ page }) => {
    const c = listen(page);
    await signInAs(page, 'owner');
    const before = c.lines.length;
    await crash(page, { message: SECRETS[0], code: 'sync_failed' });
    await expect(page.getByTestId('error-boundary')).toHaveText(GENERIC);
    await expect(page.getByTestId('error-code')).toHaveText('sync_failed');
    await expect.poll(() => c.lines.length - before).toBeGreaterThan(0);
    await page.evaluate(() => 0);
    expect(c.lines.slice(before)).toEqual(['{"event":"render_failed","errorCode":"sync_failed"}']);
    expect(await page.content()).not.toContain(SECRETS[0]);
  });

  test('STORY-096 AC4 "Try again" returns to the app and the boundary is gone', async ({ page }) => {
    await signInAs(page, 'owner');
    await crash(page, { message: 'synthetic' });
    await expect(page.getByTestId('error-boundary')).toBeVisible();
    await page.getByTestId('error-retry').click();
    await expect(page.getByTestId('error-boundary')).toHaveCount(0);
    await expect(page.getByTestId('home-title')).toBeVisible();
  });
});

// ---- a production build has no hook (STORY-096 AC4, SR-30 spirit: no test switch ships)
const HOOK = '__FHR_E2E_CRASH__';
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const holds = (dir: string) => walk(dir).filter((f) => { const b = readFileSync(f); return b.includes(Buffer.from(HOOK, 'utf8')) || b.includes(Buffer.from(HOOK, 'utf16le')); }).map((f) => f.slice(dir.length + 1));

test.describe('STORY-096 AC4 the crash hook is in the E2E build only', () => {
  test('STORY-096 AC4 the E2E build holds the hook (positive control)', () => {
    const dist = resolve(process.env.FHR_WEB_DIST ?? resolve(import.meta.dirname, '../../apps/web/dist'));
    expect(existsSync(dist), `no build at ${dist}`).toBe(true);
    expect(holds(dist).length, `${HOOK} is in the E2E build`).toBeGreaterThan(0);
  });

  test('STORY-096 AC4 a production build (no VITE_E2E_* variable) holds no crash hook in any file', async () => {
    test.setTimeout(300_000);
    const out = mkdtempSync(join(tmpdir(), 'fhr-prod-build-'));
    try {
      // the ambient VITE_STORAGE_ORIGINS (unset, or CI's http MinIO origin) is replaced for this throwaway build only: a production build needs an https origin, and this sample never leaves the temp folder
      const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITE_E2E_') && !k.startsWith('EXPO_PUBLIC_E2E_') && k !== 'VITE_STORAGE_ORIGINS')), VITE_STORAGE_ORIGINS: 'https://sample-account.r2.cloudflarestorage.com' };
      const r = spawnSync('pnpm', ['--dir', resolve(import.meta.dirname, '../../apps/web'), 'exec', 'vite', 'build', '--outDir', out, '--emptyOutDir'], { env, encoding: 'utf8', timeout: 280_000 });
      expect(r.status, `the production build ran: ${(r.stderr ?? '').slice(-300)}`).toBe(0);
      expect(walk(out).length, 'the build made files').toBeGreaterThan(0);
      expect(holds(out)).toEqual([]);
    } finally { rmSync(out, { recursive: true, force: true }); }
  });
});
