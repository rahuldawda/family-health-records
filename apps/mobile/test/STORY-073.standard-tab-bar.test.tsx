// STORY-073, STORY-132: the Standard bar never splits a word. It is one row at every text size, because its words stop growing at 17 (docs/design/look/components.md section 9). Device check: large-text flows.
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const screen = vi.hoisted(() => ({ width: 360, fontScale: 1 }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', TextInput: 'TextInput', TouchableWithoutFeedback: 'View',
  StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, useColorScheme: () => 'light', useWindowDimensions: () => ({ ...screen, height: 800, scale: 1 }),
  AccessibilityInfo: {}, findNodeHandle: () => null,
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }) }));
const { TabBar } = await import('../src/kit.tsx');

type Props = { style: Record<string, unknown>; testID?: string; children?: unknown; android_hyphenationFrequency?: string };
type El = ReactElement<Props>;
const tabs = ['Home', 'Reports', 'Trends', 'Family'].map((label) => ({ id: label.toLowerCase() as 'home', label, testID: `tab-${label}`, onPress: () => {} }));
function bar(width: number, fontScale: number) {
  Object.assign(screen, { width, fontScale });
  const root = TabBar({ tabs, current: 'home' }) as El;
  return { root: root.props.style, items: root.props.children as El[] };
}
const ORDER = ['tab-Home', 'tab-Reports', 'tab-Trends', 'tab-Family'];

describe('STORY-073 the Standard tab bar', () => {
  for (const [width, fontScale] of [[320, 1], [360, 1], [360, 1.12], [412, 1], [320, 1.15], [320, 1.4], [360, 1.6], [360, 2], [319, 1]] as const) {
    it(`STORY-073 ${width} dp at font ${fontScale}: one row of four, no side padding, at least 56 high`, () => {
      const { items } = bar(width, fontScale);
      expect(items.map((x) => x.props.testID)).toEqual(ORDER);
      for (const x of items) { expect(x.props.style.flex).toBe(1); expect(x.props.style.paddingHorizontal).toBe(0); expect(x.props.style.minHeight).toBeGreaterThanOrEqual(56); }
    });
  }
  it('STORY-073 STORY-132 a word stops growing at 17, and the longest then fits a fifth of 320 dp', () => {
    const word = (bar(320, 2).items[1]!.props.children as El);
    const face = (word.type as unknown as (p: object) => { props: { children: El[] } })(word.props);
    const text = face.props.children[1]!.props as unknown as { maxFontSizeMultiplier: number; children: string };
    expect(13 * text.maxFontSizeMultiplier).toBe(17);
    expect('Reports'.length * 17 * 0.53).toBeLessThan(320 / 5);
  });
  it('STORY-073 a tab word is not hyphenated', () => {
    for (const x of bar(360, 1).items) expect((x.props.children as El).props.android_hyphenationFrequency).toBe('none');
  });
});
