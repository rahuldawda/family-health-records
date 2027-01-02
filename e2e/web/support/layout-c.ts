// Layout C helpers (qa-lead). NEW file. Colour values are copied from docs/design/look/components.md section 2 on purpose: an independent oracle for what the browser computes.
import { expect, type Page } from '@playwright/test';
import { pageAnswered, resize } from './viewport.ts';

export const SETS = [
  { palette: 'green', mode: 'light', surface: 'rgb(244, 246, 246)', onSurface: 'rgb(18, 23, 22)', primary: 'rgb(18, 23, 22)', accent: 'rgb(27, 74, 62)' },
  { palette: 'green', mode: 'dark', surface: 'rgb(14, 18, 17)', onSurface: 'rgb(237, 241, 239)', primary: 'rgb(237, 241, 239)', accent: 'rgb(39, 90, 75)' },
  { palette: 'wine', mode: 'light', surface: 'rgb(244, 246, 246)', onSurface: 'rgb(18, 23, 22)', primary: 'rgb(18, 23, 22)', accent: 'rgb(101, 42, 54)' },
  { palette: 'wine', mode: 'dark', surface: 'rgb(14, 18, 17)', onSurface: 'rgb(237, 241, 239)', primary: 'rgb(237, 241, 239)', accent: 'rgb(121, 54, 67)' },
] as const;
/** All eight: only the accent differs from the four above. */
export const ALL_SETS = [
  ...SETS,
  { ...SETS[0], palette: 'blue', accent: 'rgb(27, 68, 98)' }, { ...SETS[1], palette: 'blue', accent: 'rgb(38, 83, 118)' },
  { ...SETS[0], palette: 'graphite', accent: 'rgb(59, 66, 65)' }, { ...SETS[1], palette: 'graphite', accent: 'rgb(73, 81, 80)' },
] as const;
export type Set4 = (typeof SETS)[number];
export const KEY = 'fhr.appearance';
export const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);
/** Saves a set and reloads, as a person who chose it earlier. */
export async function useSet(page: Page, s: { palette: string; mode: string }): Promise<void> {
  await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [KEY, JSON.stringify({ palette: s.palette, mode: s.mode })]);
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
}
/** A colour custom property, resolved by the browser to rgb(). */
export const colourVar = (page: Page, name: string): Promise<string> => page.evaluate((n) => {
  const el = document.body.appendChild(document.createElement('div'));
  el.style.color = `var(${n})`;
  const c = getComputedStyle(el).color;
  el.remove();
  return c;
}, name);
/** 200% text: the root size is never set in px (layout-c.md), so this is the browser's text setting. */
export async function largeText(page: Page): Promise<void> {
  await resize(page, { width: 360, height: 740 });
  // CSSOM, not a style tag: the app's CSP (style-src 'self') blocks injected style elements
  const [normal, large] = await page.evaluate(() => {
    const root = document.documentElement;
    const size = () => parseFloat(getComputedStyle(root).fontSize);
    root.style.fontSize = '';
    const before = size();
    root.style.fontSize = '200%';
    return [before, size()] as const;
  });
  expect(large, 'the root text is at 200% before anything is measured').toBe(normal * 2);
  await pageAnswered(page); // and the page has answered it
}
/** No sideways scroll, and no element that cuts its own words off. Returns tags and test ids only, never page text. */
export async function expectNothingCut(page: Page, label: string): Promise<void> {
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) out.push('page scrolls sideways');
    for (const e of document.querySelectorAll<HTMLElement>('main *, nav *')) {
      const s = getComputedStyle(e);
      if (!e.textContent?.trim() || e.closest('.sr-only, .visually-hidden') || e.clientWidth <= 1) continue;
      const clips = s.overflowX !== 'visible' || s.overflowY !== 'visible';
      const cut = s.textOverflow === 'ellipsis' || Number(s.webkitLineClamp) > 0 || (clips && !['auto', 'scroll'].includes(s.overflowX) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1));
      if (cut) out.push(`${e.tagName} ${e.closest('[data-testid]')?.getAttribute('data-testid') ?? ''}`);
    }
    return out;
  });
  expect(bad, label).toEqual([]);
}
