// STORY-106 AC1 to AC6 (web; tokens.md section 3). The word is onContainer on the container, the icon is the status colour.
// Source deleted on a value is one pill with both words, in the range state's colours (team lead ruling; STORY-107 AC9).
import { describe, expect, it } from 'vitest';
import { RangeStatus, StatusChip } from '../src/RangeStatus.tsx';
import { declsOf, px } from './helpers/css-rules.ts';
import { all, byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

/** "Can't tell if High or Low" has no colours of its own: it uses the noRange ones (tokens.md 3, designer's ruling), with the icon help_outline. */
const UNCLEAR_ROLE = 'no-range';
const STATES = [['high', 'high', 'High'], ['low', 'low', 'Low'], ['in_range', 'in-range', 'In range'], ['no_range', 'no-range', 'No range on report']] as const;
const pill = () => ({ ...declsOf('.range-status'), ...declsOf('.range-chip') });

describe('STORY-106 status pill', () => {
  it('STORY-106 AC1 shape and words: radius.full, 16 px weight 700, padding 4 x 12', () => {
    const d = declsOf('.range-status');
    expect(px(d['border-radius'])).toBe('999px');
    expect(d['font-size']).toBe('var(--type-body-small-size)');
    expect(d['font-weight']).toBe('700');
    expect(px(d['padding'])).toBe('4px 12px');
    expect(pill()['text-overflow']).toBeUndefined();
    expect(pill()['white-space'] ?? 'normal').not.toBe('nowrap');
  });
  it('STORY-106 AC1 the icon is 18 px (Calm 24) and Calm has its own size and padding', () => {
    expect(['18px', '1.125em']).toContain(px(declsOf('.range-status__icon')['width']));
    expect(px(declsOf('.range-status--calm .range-status__icon')['width'])).toBe('24px');
    const calm = declsOf('.range-status--calm');
    expect(calm['font-size']).toBe('var(--type-calm-body-small-size)');
    expect(px(calm['padding'])).toBe('6px 14px');
  });
  it.each(STATES)('STORY-106 AC1 %s: container fill, onContainer words, status-colour icon', (state, token) => {
    const d = declsOf(`.range-status--${state}`);
    expect(d['background'] ?? d['background-color']).toBe(`var(--color-status-${token}-container)`);
    expect(d['color']).toBe(`var(--color-status-${token}-on-container)`);
    expect(declsOf(`.range-status--${state} .range-status__icon`)['color']).toBe(`var(--color-status-${token})`);
  });
  it("STORY-106 Can't tell if High or Low has a pill in the No range colours", () => {
    const d = declsOf('.range-status--unclear');
    expect(d['background'] ?? d['background-color']).toBe(`var(--color-status-${UNCLEAR_ROLE}-container)`);
    expect(d['color']).toBe(`var(--color-status-${UNCLEAR_ROLE}-on-container)`);
    expect(declsOf('.range-status--unclear .range-status__icon')['color']).toBe(`var(--color-status-${UNCLEAR_ROLE})`);
  });
  it.each(STATES)('STORY-106 AC2 AC5 %s: icon hidden, word read, nothing focusable or tappable', (state, _token, word) => {
    const html = render(<RangeStatus state={state} testId="s" />);
    const el = byId(html, 's')!;
    expect(text(el)).toBe(word);
    expect(all(el, (e) => e.tag === 'svg').map((e) => e.attrs['aria-hidden'])).toEqual(['true']);
    expect(all(html, (e) => e.tag === 'a' || e.tag === 'button' || 'tabindex' in e.attrs)).toEqual([]);
    expect(el.attrs['class']!.split(' ')).toContain(`range-status--${state}`);
  });
  it('STORY-106 AC1 STORY-107 AC9 source deleted is inside the one pill, after the range word', () => {
    const P = RangeStatus as unknown as (p: { state: string; sourceDeleted?: boolean; testId: string }) => React.ReactElement;
    const html = render(<P state="high" sourceDeleted testId="s" />);
    const el = byId(html, 's')!;
    expect(text(el)).toBe('High Source deleted');
    expect(byId(html, 's-icon-arrow_upward')).not.toBeNull();
    expect(all(el, (e) => e.attrs['data-testid'] === 's-chip-sourceDeleted')).toHaveLength(1);
    expect(all(el, (e) => e.tag === 'svg')).toHaveLength(2);
    expect(all(html, (e) => (e.attrs['class'] ?? '').includes('range-chip--sourceDeleted'))).toEqual([]);
    expect(el.attrs['class']).toContain('range-status--high');
  });
  it('STORY-106 AC2 Unverified stays a pill of its own, with icon and word', () => {
    const html = render(<StatusChip kind="unverified" testId="s" />);
    expect(text(byId(html, 's-chip-unverified'))).toBe('Unverified');
    expect(px(declsOf('.range-chip')['border-radius'])).toBe('999px');
    expect(px(declsOf('.range-chip')['padding'])).toBe('4px 12px');
  });
  it('STORY-106 AC6 other chips take the pill shape', () => expect(px(declsOf('.chip')['border-radius'])).toBe('999px'));
});
