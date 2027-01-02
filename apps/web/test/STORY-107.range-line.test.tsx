// STORY-107 AC5, AC6 (web; tokens.md 4.3). Contract: apps/web/src/RangeLine.tsx exports RangeLine with the row fields of rangeLineLayout,
// unverified?, look? ('standard' | 'calm'), width? (for a render without a browser) and testId?. It renders nothing when there is no line.
import { describe, expect, it } from 'vitest';
import { declsOf } from './helpers/css-rules.ts';
import { all, byId } from './helpers/html.ts';
import { load, render } from './helpers/render.tsx';

type Props = { valueText: string; unit: string; low: number | null; high: number | null; rangeUnit: string; refText: string | null; status: string; unverified?: boolean; look?: 'standard' | 'calm'; width?: number; testId?: string };
const draw = async (p: Partial<Props> = {}) => {
  const { RangeLine } = await load<{ RangeLine: (p: Props) => React.ReactElement | null }>('../../src/RangeLine.tsx');
  return render(<RangeLine valueText="150" unit="mg/dL" low={100} high={200} rangeUnit="mg/dL" refText="100 - 200" status="in_range" width={320} testId="line" {...p} />);
};

describe('STORY-107 the range line', () => {
  it.each([['standard', '24'], ['calm', '28']] as const)('STORY-107 AC5 %s: %s px high, a fixed height', async (look, height) => {
    expect(byId(await draw({ look }), 'line')!.attrs['height']).toBe(height);
  });
  it.each([['in_range', '150', 'upright'], ['high', '900', 'triangle-up'], ['low', '3', 'triangle-down']])('STORY-107 AC5 %s: the marker shape says it without colour', async (status, valueText, shape) => {
    const html = await draw({ status, valueText });
    const marker = byId(html, 'line-marker')!;
    expect(marker.attrs['data-shape']).toBe(shape);
    expect(marker.attrs['data-hollow']).toBeUndefined();
    expect(marker.attrs['class']).toContain(`range-line__marker--${status}`);
    expect(byId(html, 'line-track')).not.toBeNull();
    expect(byId(html, 'line-segment')).not.toBeNull();
  });
  it('STORY-107 AC5 an unverified value has a hollow marker', async () => {
    expect(byId(await draw({ unverified: true }), 'line-marker')!.attrs['data-hollow']).toBe('true');
  });
  it('STORY-107 AC6 hidden from screen readers, not focusable, no style attribute (CSP)', async () => {
    const html = await draw();
    const svg = byId(html, 'line')!;
    expect([svg.tag, svg.attrs['aria-hidden'], svg.attrs['focusable']]).toEqual(['svg', 'true', 'false']);
    expect(all(html, (e) => 'style' in e.attrs || 'tabindex' in e.attrs || e.tag === 'a' || e.tag === 'button' || e.tag === 'title')).toEqual([]);
  });
  it('STORY-107 AC3 nothing is drawn when there is no line', async () => {
    expect(await draw({ status: 'no_range', low: null, high: null, refText: null })).toBe('');
    expect(await draw({ status: 'high' })).toBe('');
  });
  it('STORY-107 AC5 track and segment are neutral; status colour is on the marker only', () => {
    expect(declsOf('.range-line__track')['stroke']).toBe('var(--color-outline)');
    expect(declsOf('.range-line__track')['stroke-width']).toBe('2px');
    expect(declsOf('.range-line--calm .range-line__track')['stroke-width']).toBe('3px');
    expect(declsOf('.range-line__segment')['fill']).toBe('var(--color-chart-band-fill)');
    expect(declsOf('.range-line__segment')['stroke']).toBe('var(--color-outline)');
    expect(declsOf('.range-line__marker')['stroke']).toBe('var(--color-surface-container)');
    for (const [state, token] of [['high', 'high'], ['low', 'low'], ['in_range', 'in-range']]) expect(declsOf(`.range-line__marker--${state}`)['fill']).toBe(`var(--color-status-${token})`);
  });
});
