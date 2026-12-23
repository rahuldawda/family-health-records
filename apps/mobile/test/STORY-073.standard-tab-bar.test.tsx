// STORY-073 (NAVIGATION section 4, design-manager 23 Dec 2026): the Standard four-tab bar never splits a word: one row, or two rows of two at large text (the rule Calm uses). Device check: large-text flows.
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
const tabs = ['Home', 'Reports', 'Trends', 'More'].map((label) => ({ id: label, label, testID: `tab-${label}`, onPress: () => {} }));
function bar(width: number, fontScale: number) {
  Object.assign(screen, { width, fontScale });
  const root = TabBar({ tabs, current: 'Home' }) as El;
  return { root: root.props.style, items: root.props.children as El[] };
}
const ORDER = ['tab-Home', 'tab-Reports', 'tab-Trends', 'tab-More'];

describe('STORY-073 the Standard tab bar', () => {
  for (const [width, fontScale] of [[320, 1], [360, 1], [360, 1.12], [412, 1]] as const) {
    it(`STORY-073 ${width} dp at font ${fontScale}: one row of four, no side padding, at least 56 high`, () => {
      const { items } = bar(width, fontScale);
      expect(items.map((x) => x.props.testID)).toEqual(ORDER);
      for (const x of items) { expect(x.props.style.flex).toBe(1); expect(x.props.style.paddingHorizontal).toBe(0); expect(x.props.style.minHeight).toBeGreaterThanOrEqual(56); }
    });
  }
  for (const [width, fontScale] of [[320, 1.15], [320, 1.4], [360, 1.6], [360, 2], [319, 1]] as const) {
    it(`STORY-073 ${width} dp at font ${fontScale}: two rows of two, in the same order, each at least 56 high`, () => {
      const { root, items } = bar(width, fontScale);
      expect(root.flexWrap).toBe('wrap');
      expect(items.map((x) => x.props.testID)).toEqual(ORDER);
      for (const x of items) { expect(x.props.style.width).toBe('50%'); expect(x.props.style.flex).toBeUndefined(); expect(x.props.style.minHeight).toBeGreaterThanOrEqual(56); }
    });
  }
  it('STORY-073 a tab word is not hyphenated', () => {
    for (const x of bar(360, 1).items) expect((x.props.children as El).props.android_hyphenationFrequency).toBe('none');
  });
});
