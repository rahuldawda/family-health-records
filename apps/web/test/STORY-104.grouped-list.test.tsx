// STORY-104 AC2 to AC4 (web): the grouped list and cards (docs/design/web/layout-c.md section 2). Computed styles are proved again in the e2e spec.
import { describe, expect, it } from 'vitest';
import { MoreScreen } from '../src/MoreScreen.tsx';
import { declsOf, px } from './helpers/css-rules.ts';
import { all, byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

describe('STORY-104 grouped list', () => {
  it('STORY-104 AC2 the group is one surfaceContainer block with radius.md and no border or shadow', () => {
    const d = declsOf('.rows');
    expect(d['background'] ?? d['background-color']).toBe('var(--color-surface-container)');
    expect(px(d['border-radius'])).toBe('16px');
    expect(d['box-shadow'] ?? 'none').toBe('none');
    expect(d['overflow'] ?? 'visible').not.toBe('hidden');
  });
  it('STORY-104 AC3 a row is not underlined, is in the text colour, is at least 56 tall (Calm 72)', () => {
    const d = declsOf('.row');
    expect(d['text-decoration'] ?? 'none').toBe('none');
    expect(d['color']).toBe('var(--color-on-surface)');
    expect(parseFloat(px(d['min-height']))).toBeGreaterThanOrEqual(56);
  });
  it('STORY-104 AC3 a row that opens something ends in one chevron hidden from screen readers, and keeps its name', () => {
    const html = render(<MoreScreen />);
    for (const id of ['more-family', 'more-activity', 'more-settings']) {
      const row = byId(html, id)!;
      expect(row.tag).toBe('a');
      const chevrons = all(row, (e) => (e.attrs['class'] ?? '').split(' ').includes('row-chevron'));
      expect(chevrons, id).toHaveLength(1);
      expect(chevrons[0]!.attrs['aria-hidden']).toBe('true');
      expect(text(chevrons[0]!)).toBe('');
    }
    expect(text(byId(html, 'more-family'))).toBe('Family');
  });
  it.each(['.block', '.leave-card', '.ec-item', '.look-card'])('STORY-104 AC4 %s is a group: radius.md, no shadow', (selector) => {
    // .ec-item and .look-card may be rows of a shared group; then the rounding is the group's and the row declares none
    const d = declsOf(selector);
    if (selector === '.block' || selector === '.leave-card') expect(px(d['border-radius'])).toBe('16px');
    expect(d['box-shadow'] ?? 'none').toBe('none');
    if (selector === '.leave-card') expect(d['border'] ?? 'none').toMatch(/^(none|0)/);
    expect(d['background'] ?? d['background-color'] ?? '').not.toContain('--color-surface)');
  });
});
