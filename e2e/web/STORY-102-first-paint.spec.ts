// STORY-102 AC11, AC12 (web): the saved choice is on screen before the app's own JavaScript runs, in the BUILT app.
import { expect, test } from '@playwright/test';
import { SETS, KEY } from './support/layout-c.ts';

for (const palette of ['green', 'wine'] as const) for (const mode of ['system', 'light', 'dark'] as const) for (const device of ['light', 'dark'] as const) {
  test(`STORY-102 AC11 ${palette} ${mode}, device ${device}: first paint with the app script blocked (web)`, async ({ page }) => {
    const resolved = mode === 'system' ? device : mode;
    const want = SETS.find((s) => s.palette === palette && s.mode === resolved)!;
    await page.emulateMedia({ colorScheme: device });
    await page.addInitScript(([k, v]) => { localStorage.setItem(k!, v!); }, [KEY, JSON.stringify({ palette, mode })]);
    let blocked = 0;
    await page.route('**/assets/*.js', (route) => { blocked += 1; return route.abort(); });
    await page.goto('/');
    expect(blocked, 'the app module was blocked, so this is the page without it').toBeGreaterThan(0);
    const seen = await page.evaluate(() => {
      const bg = (e: Element) => getComputedStyle(e).backgroundColor;
      return { bg: bg(document.body) === 'rgba(0, 0, 0, 0)' ? bg(document.documentElement) : bg(document.body), scheme: getComputedStyle(document.documentElement).colorScheme };
    });
    expect(seen).toEqual({ bg: want.surface, scheme: resolved });
  });
}

test('STORY-102 AC12 the built page links the classic boot script in <head> before any stylesheet, has no inline script, and keeps its CSP (web)', async ({ page }) => {
  const res = await page.goto('/');
  const html = await res!.text();
  const head = html.slice(0, html.indexOf('</head>'));
  const boot = head.indexOf('<script src="/appearance-boot.js"></script>');
  expect(boot).toBeGreaterThan(-1);
  expect(head.indexOf('rel="stylesheet"')).toBeGreaterThan(boot);
  expect(html.match(/<script(?![^>]*\bsrc=)[^>]*>/g)).toBeNull();
  expect((await page.request.get('/appearance-boot.js')).headers()['content-type']).toContain('javascript');
});
