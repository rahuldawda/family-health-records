// STORY-014 AC-2 on Android (run 51344024676): with the keyboard open, "Save" of "Change this value" was under it. Neither the screen nor a sheet's own window is resized edge to edge, so the app
// measures what the keyboard covers (modules/fhr-keyboard-inset) and keeps its content above it. These tests play the measure's part; that the keyboard is measured right, only a device shows.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactElement } from 'react';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', TouchableWithoutFeedback: 'View',
  StyleSheet: { create: <T,>(s: T) => s, flatten: (s: unknown) => s, absoluteFill: {}, hairlineWidth: 1 }, useColorScheme: () => 'light', AccessibilityInfo: {}, findNodeHandle: () => null, Platform: { OS: 'android' },
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/AppRoot.tsx', () => ({ AppRoot: () => createElement('app-root') }));
vi.mock('../modules/fhr-keyboard-inset/index.ts', () => ({ KeyboardInsetView: 'keyboard-measure' }));

const { KeyboardSafe, attachKeyboardMeasure } = await import('../src/keyboard-safe.tsx');
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const { AddTest } = await import('../src/trends/AddTest.tsx');
const { Sheet } = await import('../src/kit.tsx');

const noop = () => {};
const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s && typeof s === 'object' ? (s as Record<string, unknown>) : {});
const all = (tree: (Node | string)[], above: Node[] = []): { node: Node; above: Node[] }[] => tree.flatMap((n) => (typeof n === 'string' ? [] : [{ node: n, above }, ...all(n.children, [...above, n])]));
const find = (tree: (Node | string)[], pick: (n: Node) => boolean) => all(tree).find((x) => pick(x.node));
const byId = (id: string) => (n: Node) => n.props.testID === id;
/** draws, then has every measure report that the keyboard covers `height` dp, and draws again */
async function withKeyboard(el: ReactElement, height: number) {
  const first = await renderSettled(el);
  for (const { node } of all(first)) if (node.type === 'keyboard-measure') (node.props.onOverlap as (e: unknown) => void)({ nativeEvent: { height } });
  return renderSettled(el);
}
/** what the boxes around an element lift it by, all together (300 once is right; 600 would be twice) */
const raised = (above: Node[]) => above.reduce((sum, n) => sum + Number(flat(n.props.style).paddingBottom ?? 0) * (n.type === 'View' && flat(n.props.style).flex === 1 ? 1 : 0), 0);

const value = { id: 'v1', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', rawText: 'LDL 142' } as never;
const change = createElement(ChangeValue, { state: { saving: false, problem: null } as never, store: {} as never, value, online: true, onClose: noop });
const addTest = createElement(AddTest, { chart: { series: [] } as never, series: [], online: true, onAdd: noop, onOpenOwn: noop, onClose: noop });
const sheet = createElement(Sheet, { onClose: noop, children: createElement('TextInput', { testID: 'in-sheet' }) });

beforeEach(() => { resetRender(); attachKeyboardMeasure('keyboard-measure' as never); });

describe('STORY-014 AC-2 the keyboard never covers Save', () => {
  it.each([['Change this value', change, 'review-change-save'], ['Add a test', addTest, 'trend-add-confirm'], ['a kit sheet', sheet, 'in-sheet']])('STORY-014 AC-2 %s: the content moves up by what the keyboard covers, once', async (_name, el, id) => {
    const tree = await withKeyboard(el, 300);
    const hit = find(tree, (n) => n.props.testID === id);
    expect(hit).toBeDefined();
    expect(hit!.above.some((n) => n.type === 'Modal')).toBe(true);
    expect(raised(hit!.above)).toBe(300);
    // the measure is inside the sheet's own window
    expect(find(tree, (n) => n.type === 'keyboard-measure')!.above.some((n) => n.type === 'Modal')).toBe(true);
  });
  it('STORY-014 AC-2 nothing moves when the keyboard covers nothing (closed, or the system resized the window itself), or without a measure', async () => {
    expect(raised(find(await withKeyboard(change, 0), byId('review-change-save'))!.above)).toBe(0);
    resetRender(); attachKeyboardMeasure(null);
    expect(raised(find(await withKeyboard(change, 300), byId('review-change-save'))!.above)).toBe(0);
  });
  it('STORY-014 AC-2 at 200% text the field and Save both stay reachable: each has its own scroll area, and the field area keeps a height', async () => {
    const tree = await withKeyboard(change, 300);
    const save = find(tree, byId('review-change-save'))!.above.filter((n) => n.type === 'ScrollView').at(-1)!;
    const field = find(tree, (n) => n.type === 'TextInput')!.above.filter((n) => n.type === 'ScrollView').at(-1)!;
    expect(save).toBeDefined(); expect(save).not.toBe(field);
    expect(save.props.keyboardShouldPersistTaps).toBe('handled');
    expect(flat(save.props.style).flexShrink).toBe(1);
    expect(Number(flat(field.props.style).minHeight)).toBeGreaterThanOrEqual(140);
  });
  it('STORY-014 AC-2 "Add a test" scrolls as a whole, and a press with the keyboard open acts at once', async () => {
    const tree = await withKeyboard(addTest, 300);
    const outer = find(tree, byId('trend-add-confirm'))!.above.find((n) => n.type === 'ScrollView');
    expect(outer?.props.keyboardShouldPersistTaps).toBe('handled');
  });
  it('STORY-014 AC-2 ordinary screens: the whole app is inside one such box, with the measure of the app window', async () => {
    attachKeyboardMeasure(null);
    const { default: Index } = await import('../app/index.tsx');
    const tree = await withKeyboard(createElement(Index), 300);
    expect(raised(find(tree, (n) => n.type === 'app-root')!.above)).toBe(300);
  });
  it('STORY-014 AC-2 a height that is no number is taken as nothing covered', async () => {
    const tree = await withKeyboard(createElement(KeyboardSafe, { children: createElement('app-root') }), Number.NaN);
    expect(find(tree, (n) => n.type === 'app-root')!.above.map((n) => flat(n.props.style).paddingBottom ?? 0).every((p) => p === 0)).toBe(true);
  });
});
