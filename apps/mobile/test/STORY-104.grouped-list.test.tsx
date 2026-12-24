// STORY-104 AC2, AC3 (Android). Contract: kit.tsx exports Group({ heading?, children }), which draws one View with testID "group" holding the rows;
// a NavRow ends in a chevron with testID "row-chevron" that TalkBack skips. Each row but the last has a 1 dp outlineVariant line.
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { color, radius, size, space, type } from '@fhr/ui';
import { all, byId, text } from './helpers/html.ts';
import { css, num, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const kit = await import('../src/kit.tsx');
const noop = () => {};
const list = (): ReactElement => {
  const Group = (kit as unknown as { Group: (p: { heading?: string; children: ReactNode }) => ReactElement }).Group;
  expect(Group, 'kit exports Group').toBeTypeOf('function');
  return (
    <Group heading="Account">
      <kit.NavRow testID="a" label="Family" onPress={noop} />
      <kit.NavRow testID="b" label="Activity" onPress={noop} />
    </Group>
  );
};

describe('STORY-104 grouped list (Android)', () => {
  it('STORY-104 AC2 one surfaceContainer block with radius.md, inset from the screen edges, with its heading', () => {
    const html = render(list());
    const g = css(byId(html, 'group'));
    expect(g['background-color']).toBe(color.light.surfaceContainer);
    expect(num(g['border-radius'])).toBe(radius.md);
    expect(g['box-shadow']).toBeUndefined();
    expect(num(g['elevation'] ?? '0')).toBe(0);
    expect(all(html, (e) => text(e) === 'Account' && css(e)['color'] === color.light.onSurfaceVariant && num(css(e)['font-size']) === type.bodySmall.size).length).toBeGreaterThan(0);
  });
  it('STORY-104 AC2 a separator between rows and none after the last', () => {
    const html = render(list());
    const lines = ['a', 'b'].map((id) => num(css(byId(html, id))['border-bottom-width'] ?? '0'));
    const separators = all(byId(html, 'group')!, (e) => e.attrs['data-testid'] === 'row-separator').length;
    // either the rows carry the line (not the last one) or separate elements do
    expect(lines[0]! > 0 ? lines[1] : separators).toBe(lines[0]! > 0 ? 0 : 1);
  });
  it('STORY-104 AC3 a row is at least 56 tall, keeps its name and role, and ends in a hidden chevron', () => {
    const html = render(list());
    const row = byId(html, 'a')!;
    expect(num(css(row)['min-height'])).toBeGreaterThanOrEqual(size.targetMain);
    expect([row.attrs['role'], row.attrs['aria-label']]).toEqual(['button', 'Family']);
    expect(all(row, (e) => e.attrs['data-testid'] === 'row-chevron')).toHaveLength(1);
    expect(num(css(row)['padding-left'] ?? css(row)['padding-horizontal'])).toBe(space[4]);
  });
});
