// CSP (web-qa): the page's own Content-Security-Policy meta tag has no unsafe-inline or unsafe-eval in script-src, and no script loads
// from another origin. The `_headers` file (what Cloudflare Pages serves) is checked in apps/web/test/ because `vite preview` does not apply it.
import { expect, test } from '@playwright/test';

for (const path of ['/', '/privacy']) {
  test.describe(`STORY-091 CSP on ${path}`, () => {
    test(`STORY-091 compliance ${path} has a CSP meta tag whose script-src has no unsafe-inline or unsafe-eval`, async ({ page }) => {
      await page.goto(path);
      const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
      expect(csp, 'CSP meta tag').toBeTruthy();
      const script = /(?:^|;)\s*script-src\s+([^;]*)/.exec(csp!)?.[1] ?? /(?:^|;)\s*default-src\s+([^;]*)/.exec(csp!)?.[1] ?? '';
      expect(script, 'script-src (or default-src) present').not.toBe('');
      expect(script).not.toMatch(/unsafe-inline|unsafe-eval|\*|https?:/);
    });

    test(`STORY-091 compliance ${path} loads no script from another origin`, async ({ page }) => {
      const scripts: string[] = [];
      page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url()); });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      expect(scripts.length, 'the page loads at least its own script').toBeGreaterThan(0);
      const origin = new URL(page.url()).origin;
      expect(scripts.filter((u) => new URL(u).origin !== origin)).toEqual([]);
    });
  });
}
