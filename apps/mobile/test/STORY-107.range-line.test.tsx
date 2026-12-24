// STORY-107 AC5, AC6 (Android; tokens.md 4.3). Contract: apps/mobile/src/RangeLine.tsx exports RangeLine with the row fields of rangeLineLayout,
// unverified?, look?, width? (before the first layout) and testId?. It draws with the react-native-svg names of ADR-011 rule 4 and renders nothing when there is no line.
import { describe, expect, it, vi } from 'vitest';
import { color } from '@fhr/ui';
import { all, byId } from './helpers/html.ts';
import { load, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);

type Props = { valueText: string; unit: string; low: number | null; high: number | null; rangeUnit: string; refText: string | null; status: string; unverified?: boolean; look?: 'standard' | 'calm'; width?: number; testId?: string };
const draw = async (p: Partial<Props> = {}) => {
  const { RangeLine } = await load<{ RangeLine: (p: Props) => React.ReactElement | null }>('../../src/RangeLine.tsx');
  return render(<RangeLine valueText="150" unit="mg/dL" low={100} high={200} rangeUnit="mg/dL" refText="100 - 200" status="in_range" width={320} testId="line" {...p} />);
};
const c = color.light as Record<string, string>;
/** A colour set on the shape itself or on the group around it. */
const used = (html: string, id: string, attr: 'fill' | 'stroke') => { const e = byId(html, id)!; return e.attrs[attr] ?? all(e, (x) => attr in x.attrs)[0]?.attrs[attr]; };

describe('STORY-107 the range line (Android)', () => {
  it.each([['standard', '24'], ['calm', '32']] as const)('STORY-107 AC5 %s: %s dp high', async (look, height) => {
    expect(byId(await draw({ look }), 'line')!.attrs['height']).toBe(height);
  });
  it.each([['in_range', '150', 'statusInRange', 'circle'], ['high', '900', 'statusHigh', 'path'], ['low', '3', 'statusLow', 'path']])('STORY-107 AC5 %s: marker shape and status colour, neutral track and segment', async (status, valueText, role, tag) => {
    const html = await draw({ status, valueText });
    const marker = byId(html, 'line-marker')!;
    expect(marker.tag === tag || all(marker, (e) => e.tag === tag).length === 1).toBe(true);
    expect(used(html, 'line-marker', 'fill')).toBe(c[role]);
    expect(used(html, 'line-marker', 'stroke')).toBe(c['surfaceContainer']);
    expect(used(html, 'line-segment', 'fill')).toBe(c['chartBandFill']);
    expect(used(html, 'line-segment', 'stroke')).toBe(c['outline']);
    expect(used(html, 'line-track', 'stroke') ?? used(html, 'line-track', 'fill')).toBe(c['outline']);
  });
  it('STORY-107 AC5 an unverified value has a hollow marker with a 2.5 dp outline in the status colour', async () => {
    const html = await draw({ unverified: true });
    expect(used(html, 'line-marker', 'stroke')).toBe(c['statusInRange']);
    expect(String(used(html, 'line-marker', 'fill'))).not.toBe(c['statusInRange']);
  });
  it('STORY-107 AC6 hidden from TalkBack and not touchable', async () => {
    const html = await draw();
    expect(html).not.toBe('');
    expect(all(html, (e) => e.tag === 'button' || e.tag === 'text')).toEqual([]);
    const hidden = all(html, (e) => e.attrs['importantforaccessibility'] === 'no-hide-descendants' || e.attrs['accessibilityelementshidden'] !== undefined);
    expect(hidden.length).toBeGreaterThan(0);
  });
  it('STORY-107 AC3 nothing is drawn when there is no line', async () => {
    expect(await draw({ status: 'no_range', low: null, high: null, refText: null })).toBe('');
    expect(await draw({ status: 'high' })).toBe('');
  });
});
