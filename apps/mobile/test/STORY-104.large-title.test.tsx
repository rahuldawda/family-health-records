// STORY-104 AC1 (Android): the title is one large, left-aligned, wrapping heading. The 16% of window width cap stays (design ruling 23 Dec 2026).
import { describe, expect, it, vi } from 'vitest';
import { type } from '@fhr/ui';
import { all, byId, text } from './helpers/html.ts';
import { css, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { Title } = await import('../src/kit.tsx');

describe('STORY-104 AC1 large title (Android)', () => {
  it('STORY-104 AC1 headline size and weight, a heading, never cut, not centred', () => {
    const html = render(<Title testID="t">Settings</Title>);
    const t = byId(html, 't')!;
    expect(text(t)).toBe('Settings');
    expect(all(html, (e) => e.attrs['role'] === 'heading')).toHaveLength(1);
    expect(css(t)['font-size']).toBe(`${type.headline.size}px`);
    expect(css(t)['font-weight']).toBe(String(type.headline.weight));
    expect(css(t)['text-align'] ?? 'left').not.toBe('center');
    expect(t.attrs['data-number-of-lines']).toBeUndefined();
  });
});
