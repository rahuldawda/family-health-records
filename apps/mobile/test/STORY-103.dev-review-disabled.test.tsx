// STORY-103 AC11 (developer test): the review screen's own controls keep opacity 1 when off and take the disabled colours, like the kit buttons.
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
  useContext: (c: { _currentValue: unknown }) => c._currentValue,
  useEffect: () => {},
}));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', TextInput: 'TextInput', TouchableWithoutFeedback: 'Touchable', StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 640, scale: 1, fontScale: 1 }), AccessibilityInfo: {}, findNodeHandle: () => null }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: () => null }));

const { color } = await import('@fhr/ui');
const { CropPicture, MoreMenu } = await import('../src/review/parts.tsx');
const c = color.light;

interface El { type: unknown; props: Record<string, any> }
function draw(node: ReactNode): El[] {
  if (Array.isArray(node)) return node.flatMap(draw);
  if (node === null || typeof node !== 'object') return [];
  const el = node as unknown as El;
  if (typeof el.type === 'function') return draw((el.type as (p: unknown) => ReactNode)(el.props));
  return [...(typeof el.type === 'string' ? [el] : []), ...draw(el.props.children as ReactNode)];
}
const css = (e: El): Record<string, unknown> => Object.assign({}, ...[e.props.style].flat(3).filter(Boolean));
const byId = (tree: El[], id: string) => tree.find((e) => e.props.testID === id)!;
const wordColours = (e: El) => draw(e.props.children as ReactNode).filter((x) => x.type === 'Text').map((x) => css(x).color);

describe('STORY-103 AC11 review controls that are off (Android)', () => {
  it('STORY-103 AC11 "More" keeps opacity 1 and draws its word in the disabled colour', () => {
    const b = byId(draw(<MoreMenu disabled onNotResult={() => {}} />), 'review-more');
    expect(css(b).opacity ?? 1).toBe(1);
    expect(wordColours(b)).toEqual([c.onSurfaceVariant]);
  });
  it('STORY-103 AC11 "Smaller" at the smallest size keeps opacity 1 with the pale border; "Bigger" is as before', () => {
    const pic = { uri: 'x', privateDir: 'd', width: 100, height: 100, view: { crop: { x: 0, y: 0, w: 1, h: 0.1 } }, row: { x: 0, y: 0, w: 1, h: 0.05 } };
    const tree = draw(<CropPicture state={{ k: 'ready', pic: pic as never }} alt="row" onRetry={() => {}} />);
    const off = byId(tree, 'review-crop-smaller');
    expect([css(off).opacity ?? 1, css(off).borderColor, css(off).borderWidth, css(off).backgroundColor]).toEqual([1, c.outlineVariant, 1.5, 'transparent']);
    expect(wordColours(off)).toEqual([c.onSurfaceVariant]);
    expect(wordColours(byId(tree, 'review-crop-bigger'))).toEqual([c.primary]);
  });
});
