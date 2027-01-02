// Throwaway diagnosis on the branch try/webkit-two, never merged. Made-up people only. Prints what happens around Back on Trends, and around the message of "Check this value".
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld } from './support/review.ts';

/** Every change of the height, the place and what is drawn, every move of the page by a script or the browser, and every press, with the time. */
const watch = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { __log: string[]; __mark: (s: string) => void };
  w.__log = []; const t0 = performance.now(); let last = '';
  const drawn = () => (document.querySelector('[data-testid="trends-loading"]') ? 'trends-loading' : document.querySelector('[data-testid^="trends-row-"]') ? 'trends-rows' : document.querySelector('[data-testid="trends-error"]') ? 'trends-error' : document.querySelector('[data-testid="trends-offline"]') ? 'trends-offline' : document.querySelector('[data-testid="home-title"]') ? 'home' : document.querySelector('[data-testid="trends-title"]') ? 'trends-other' : 'other');
  const now = () => { const d = document.documentElement; return d && document.body ? `h ${d.scrollHeight} y ${Math.round(window.scrollY * 10) / 10} ${location.pathname} ${drawn()} grey ${document.querySelectorAll('.look-loading__row').length}` : ''; };
  w.__mark = (s) => { w.__log.push(`${Math.round(performance.now() - t0)} ${s} | ${now()}`); last = now(); };
  const look = (s: string) => { const n = now(); if (n !== last) { last = n; w.__log.push(`${Math.round(performance.now() - t0)} ${s} | ${n}`); } };
  setInterval(() => look('50ms'), 50);
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => look('dom')).observe(document.body, { childList: true, subtree: true }));
  window.addEventListener('scroll', () => look('scroll'), { passive: true });
  window.addEventListener('popstate', () => w.__mark(`popstate place ${String((history.state as { fhrPlace?: number } | null)?.fhrPlace)}`), true);
  for (const e of ['pointerdown', 'mousedown', 'click', 'touchstart', 'keydown', 'wheel']) window.addEventListener(e, (x) => w.__mark(`${e} ${(x.target as Element | null)?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? ''} at ${(x as MouseEvent).clientX},${(x as MouseEvent).clientY}`), true);
  // the order of what goes and comes, without measuring anything
  const cls = (n: unknown) => { const e = n as Element; return `${e.nodeName}.${typeof e.className === 'string' ? e.className : ''}`; };
  const at = () => Math.round((performance.now() - t0) * 10) / 10;
  for (const way of ['removeChild', 'insertBefore', 'appendChild'] as const) { const plain = Node.prototype[way] as (...a: unknown[]) => unknown; (Node.prototype as unknown as Record<string, unknown>)[way] = function (this: Node, ...a: unknown[]) { const r = plain.apply(this, a); if (location.pathname === '/trends' && document.contains(this) && w.__log.length < 400) w.__log.push(`${at()}   ${way} ${cls(a[0])}`); return r; }; }
  const focus = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (o) { if (location.pathname === '/trends') w.__log.push(`${at()}   focus ${cls(this)} ${JSON.stringify(o)}`); focus.call(this, o); };
  const to = window.scrollTo.bind(window); window.scrollTo = ((...a: [number, number]) => { to(...a); w.__mark(`scrollTo ${a.join(',')}`); }) as typeof window.scrollTo;
  const into = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (a) { into.call(this, a); w.__mark(`scrollIntoView ${JSON.stringify(a)}`); };
  const rep = history.replaceState.bind(history); history.replaceState = (s, t, u) => { rep(s, t, u); w.__mark(`replaceState ${JSON.stringify(s)}`); };
  const off = window.removeEventListener.bind(window); window.removeEventListener = ((...a: Parameters<typeof off>) => { if (a[0] === 'wheel') w.__mark('watch ends'); off(...a); }) as typeof window.removeEventListener;
});
const print = async (page: Page, label: string, from = 0) => { for (const l of (await page.evaluate(() => (window as unknown as { __log: string[] }).__log)).slice(from)) console.log(`${label} ${l}`); };

test('ZZ Back on Trends at 200% text, as the third case of the top of a new screen', async ({ page }, info) => {
  requireEnv();
  await seedReviewWorld(db(), {});
  await page.setViewportSize({ width: 360, height: 500 });
  await watch(page);
  await signInAs(page, 'owner');
  await T(page, 'nav-trends').click();
  await expect(T(page, 'trends-title')).toBeVisible();
  const from = await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; return (window as unknown as { __log: string[] }).__log.length; });
  await expect.poll(() => page.evaluate(() => { window.scrollTo(0, 200); return scrollY; })).toBe(200);
  await page.evaluate(() => (window as unknown as { __mark: (s: string) => void }).__mark('before the press on Home'));
  await T(page, 'nav-home').click();
  await expect(T(page, 'home-title')).toBeVisible();
  await page.evaluate(() => (window as unknown as { __mark: (s: string) => void }).__mark('before Back'));
  await page.goBack();
  await page.waitForTimeout(3_000);
  const y = await page.evaluate(() => scrollY);
  const label = `BACK#${info.repeatEachIndex}`;
  console.log(`${label} END y ${y} ${y === 200 ? 'ok' : 'WRONG'}`);
  // the whole chain of a wrong one, and of the first two that are right
  if (y !== 200 || info.repeatEachIndex < 2) await print(page, label, from);
});

test('ZZ the message of Check this value at 320 x 640', async ({ page }, info) => {
  requireEnv();
  await page.setViewportSize({ width: 320, height: 640 });
  const w = await seedReviewWorld(db(), {});
  await page.addInitScript(() => {
    const g = window as unknown as { __snack: string[] }; g.__snack = []; const t0 = performance.timeOrigin; void t0;
    const say = (s: string) => { const b = document.querySelector('[data-testid="review-snackbar"]')?.getBoundingClientRect(); const y = document.querySelector('[data-testid="review-yes"]')?.getBoundingClientRect(); g.__snack.push(`${s} | message ${b ? `${Math.round(b.top)} to ${Math.round(b.bottom)}` : 'none'}, yes ${y ? `${Math.round(y.top)} to ${Math.round(y.bottom)}` : 'none'}, y ${Math.round(window.scrollY)}`); };
    for (const e of ['mousemove', 'pointerdown', 'click']) document.addEventListener(e, (x) => say(`${e} at ${(x as MouseEvent).clientX},${(x as MouseEvent).clientY}`), true);
    for (const e of ['mouseover', 'mouseout']) document.addEventListener(e, (x) => { const at = x.target as Element; if (at.closest?.('[data-testid="review-snackbar"]')) say(`${e} message at ${(x as MouseEvent).clientX},${(x as MouseEvent).clientY}`); }, true);
    window.addEventListener('scroll', () => say('scroll'), { passive: true });
    const start = window.setTimeout.bind(window); const stop = window.clearTimeout.bind(window); const mine = new Set<number>();
    window.setTimeout = ((f: TimerHandler, ms?: number, ...a: unknown[]) => { const long = ms !== undefined && ms >= 14_000 && ms <= 16_000; const id = start(long ? () => { say('the 15 s timer ends'); (f as () => void)(); } : f, ms, ...a); if (long) { mine.add(id); say('the 15 s timer starts'); } return id; }) as typeof window.setTimeout;
    window.clearTimeout = ((id?: number) => { if (id !== undefined && mine.delete(id)) say('the 15 s timer is stopped'); stop(id); }) as typeof window.clearTimeout;
  });
  await page.clock.install();
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true');
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true');
  await T(page, 'review-yes').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => (window as unknown as { __snack: string[] }).__snack.push('--- clock goes 16 s on'));
  await page.clock.fastForward(16_000);
  const gone = await T(page, 'review-snackbar').waitFor({ state: 'detached', timeout: 4_000 }).then(() => true, () => false);
  const label = `MESSAGE#${info.repeatEachIndex}`;
  console.log(`${label} END ${gone ? 'ok' : 'WRONG'}`);
  if (!gone || info.repeatEachIndex < 2) for (const l of await page.evaluate(() => (window as unknown as { __snack: string[] }).__snack)) console.log(`${label} ${l}`);
});
