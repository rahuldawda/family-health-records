// STORY-106 AC7, AC8 (web): the selected tab is marked by its weight and a heavier icon, not by colour alone (STORY-133).
import { describe, expect, it } from 'vitest';
import { AppNav } from '../src/AppNav.tsx';
import { declsOf } from './helpers/css-rules.ts';
import { all, byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const TABS = ['nav-home', 'nav-reports', 'nav-trends', 'nav-family', 'add-report'];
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
    expect(TABS.map((id) => byId(html, id)!.attrs['aria-current'] ?? '')).toEqual(['', '', 'page', '', '']);
  });
  it('STORY-106 AC7 AC8 STORY-133 AC27 selected: full ink, weight 500 and a heavier icon, no pill; the others second ink', () => {
    const on = declsOf("html[data-phone] .appnav-item[aria-current='page']");
    expect([on['color'], on['font-weight']]).toEqual(['var(--color-ink)', '500']);
    expect(declsOf("html[data-phone] .appnav-item[aria-current='page'] .appnav-icon")['background']).toBe('none');
    expect(Number(declsOf("html[data-phone] .appnav-item[aria-current='page'] .look-icon")['stroke-width'])).toBeGreaterThan(1.5);
    expect(declsOf('html[data-phone] .appnav-item')['color']).toBe('var(--color-ink2)');
    expect(declsOf('.appnav-item')['font-weight']).toBe('400');
  });
});
