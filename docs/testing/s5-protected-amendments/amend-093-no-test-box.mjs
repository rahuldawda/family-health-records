#!/usr/bin/env node
// Amendment to PROTECTED STORY-093 web tests (qa-lead, 23 Dec 2026; design ruling: the "2 pages" test box leaves web Standard Home before the first family build). Apply together with, or
// before, the product change that removes the box from apps/web/src/HomeScreen.tsx; red until that change is in. Android keeps the box in its E2E build only (STORY-095 smoke flows), so
// nothing under e2e/mobile changes. The plural rule stays covered in Node by packages/i18n/test/STORY-093.catalogue-keys.test.ts (AC3: "1 page", "2 pages", "0 pages", en-XA).
//
//   node docs/testing/s5-protected-amendments/amend-093-no-test-box.mjs --check
//   node docs/testing/s5-protected-amendments/amend-093-no-test-box.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const jobs = {
  'apps/web/test/STORY-093.home-screen.test.tsx': [
    [`describe('STORY-093 web home screen', () => {
  it('STORY-093 renders one h1 with the app name and the "2 pages" sample in English', () => {`, `/** The catalogue's tagline as the server render writes it. */
const tagline = (locale: string) => renderToString(<>{createI18n({ locale }).instance.t('home.tagline')}</>);

describe('STORY-093 web home screen', () => {
  it('STORY-093 renders one h1 with the app name and the tagline in English, and no "2 pages" test box', () => {`],
    [`    expect(html).toContain('2 pages');
    expect(html).toContain('data-testid="home-title"');
    expect(html).toContain('data-testid="home-pages"');`, `    expect(html).toContain(tagline('en-IN'));
    expect(html).toContain('data-testid="home-title"');
    expect(html).not.toContain('2 pages');
    expect(html).not.toContain('data-testid="home-pages"');`],
    [`    expect(html).not.toContain('2 pages');
  });
});`, `    expect(tagline('en-XA')).not.toBe(tagline('en-IN'));
    expect(html).toContain(tagline('en-XA'));
    expect(html).not.toContain('Family Health Records');
  });
});`],
  ],
  'apps/web/test/STORY-093.home-slots.test.tsx': [
    [`describe('STORY-093 Home: the title and the page count, no Settings`, `describe('STORY-093 Home: the title, no Settings`],
    [`    expect(ids).toEqual(['home-pages', 'home-title']);`, `    expect(ids).toEqual(['home-title']);`],
    [`still draws the title and the page count, and no button`, `still draws the title, and no button`],
  ],
  'e2e/web/STORY-093-home-smoke.spec.ts': [
    [`// Owner: web-qa. Stable test ids on the screen: home-title, home-pages.`, `// Owner: web-qa. Stable test id on the screen: home-title. The "2 pages" test box of slice 1 is gone from the web (amend-093-no-test-box.mjs).`],
    [`    test(\`STORY-093 \${locale} renders the plural sample from key common.pages with count 2 as "2 pages"\`, async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('home-pages')).toHaveText('2 pages');
    });`, `    test(\`STORY-093 \${locale} shows no "2 pages" test box\`, async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('home-title')).toBeVisible();
      await expect(page.getByTestId('home-pages')).toHaveCount(0);
      await expect(page.getByRole('main').getByText('2 pages', { exact: true })).toHaveCount(0);
    });`],
    [`      expect(text.replace('Family Health Records', '').replace('2 pages', '').trim().length, 'a tagline sits between the title and the sample line').toBeGreaterThan(5);`,
      `      await expect(main.getByText("Keep your family's medical documents safe and in one place.", { exact: true }), 'the tagline is on Home').toBeVisible();`],
    [`  test('STORY-093 en-XA renders the plural sample pseudo-localised: it keeps the number 2 but is not "2 pages"', async ({ page }) => {
    await page.goto('/');
    const pages = (await page.getByTestId('home-pages').innerText()).trim();
    expect(pages).toContain('2');
    expect(pages).not.toBe('2 pages');
    expect(pages).toMatch(/[\\u00C0-\\u024F]/);
    expect(pages).not.toContain('{{');
  });`, `  test('STORY-093 en-XA renders the tagline pseudo-localised', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('home-title')).toBeVisible();
    const tagline = (await page.locator('.home-tagline').innerText()).trim();
    expect(tagline).not.toBe("Keep your family's medical documents safe and in one place.");
    expect(tagline).toMatch(/[\\u00C0-\\u024F]/);
    expect(tagline).not.toContain('{{');
  });`],
  ],
};

const out = [];
for (const [file, pairs] of Object.entries(jobs)) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  for (const [old, neu] of pairs) {
    const found = text.split(old).length - 1;
    if (found !== 1) { process.stderr.write(`${file}: expected once, found ${found}: ${old.slice(0, 80)}\nNothing was changed.\n`); process.exit(1); }
    text = text.replace(old, () => neu);
  }
  out.push([path, file, text]);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [path, file, text] of out) { writeFileSync(path, text); process.stdout.write(`amended ${file}\n`); }
