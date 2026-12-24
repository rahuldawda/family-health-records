// STORY-106 AC7, AC8 (web): the selected tab is marked by a pill behind its icon and by weight, not by colour alone.
import { describe, expect, it } from 'vitest';
import { AppNav } from '../src/AppNav.tsx';
import { declsOf, px } from './helpers/css-rules.ts';
import { all, byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const TABS = ['nav-home', 'nav-reports', 'nav-trends', 'nav-more'];
const nav = () => render(<AppNav route="trends"><main /></AppNav>);
const has = (e: { attrs: Record<string, string> }, c: string) => (e.attrs['class'] ?? '').split(' ').includes(c);

describe('STORY-106 tab indicator', () => {
  it('STORY-106 AC7 each tab has a hidden icon in its own box, and a word', () => {
    const html = nav();
    for (const id of TABS) {
      const tab = byId(html, id)!;
      const box = all(tab, (e) => has(e, 'appnav-icon'));
      expect(box, id).toHaveLength(1);
      expect(all(box[0]!, (e) => e.tag === 'svg').map((e) => e.attrs['aria-hidden'])).toEqual(['true']);
      expect(text(tab).length, `${id} keeps its word`).toBeGreaterThan(0);
    }
    expect(TABS.map((id) => byId(html, id)!.attrs['aria-current'] ?? '')).toEqual(['', '', 'page', '']);
  });
  it('STORY-106 AC7 AC8 selected: primaryContainer pill behind the icon, label primary 700; others onSurfaceVariant 400', () => {
    const pill = declsOf(".appnav-item[aria-current='page'] .appnav-icon");
    expect(pill['background'] ?? pill['background-color']).toBe('var(--color-primary-container)');
    expect(pill['color']).toBe('var(--color-on-primary-container)');
    expect(px(declsOf('.appnav-icon')['border-radius'])).toBe('999px');
    const on = declsOf(".appnav-item[aria-current='page']");
    expect([on['color'], on['font-weight']]).toEqual(['var(--color-primary)', '700']);
    const off = declsOf('.appnav-item');
    expect([off['color'], off['font-weight']]).toEqual(['var(--color-on-surface-variant)', '400']);
  });
});
