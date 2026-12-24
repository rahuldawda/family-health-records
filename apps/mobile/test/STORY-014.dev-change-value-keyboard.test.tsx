// STORY-014 (design section 162): in "No, change it" the value field asks for the keyboard when it is laid out, once per opening, through the native side; with the keyboard, "Value" is scrolled into view.
// Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', findNodeHandle: (field: { tag?: number }) => field.tag ?? null }));
const showKeyboard = vi.hoisted(() => vi.fn<(tag: number) => Promise<void>>());
vi.mock('../modules/fhr-keyboard-inset/index.ts', () => ({ KeyboardInsetView: 'keyboard-measure', showKeyboard }));
vi.mock('../src/AppRoot.tsx', () => ({ AppRoot: 'View' }));
vi.mock('../src/update/useUpdateCheck.ts', () => ({ useUpdateCheck: () => {} }));
vi.mock('../src/keyboard-safe.tsx', () => ({ KeyboardSafe: 'View', attachKeyboardMeasure: () => {} }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: { fontSize: 16, lineHeight: 24 } }), Button: 'Pressable', Heading: 'Text' }));
vi.mock('../src/review/Notices.tsx', () => ({ SaveNotices: 'View' }));
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const focusOnOpen = await import('../src/focus-on-open.ts');
const { default: Index } = await import('../app/index.tsx');

const value = { markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL' } as unknown as ReviewValue;
const sheet = <ChangeValue state={{ saving: false, problem: null } as unknown as ReviewState} store={{} as ReviewStore} value={value} online onClose={() => {}} />;
let tree: (Node | string)[] = [];
const draw = async () => { tree = await renderSettled(sheet); };
const field = () => byTestId(tree, 'review-change-value')!;
const focus = vi.fn();
const ask = vi.fn();
function layOut() {
  (field().props.ref as { current: unknown }).current = { focus };
  (field().props.onLayout as () => void)();
}
const open = async () => { resetRender(); await draw(); };
beforeEach(() => { focus.mockClear(); ask.mockClear(); showKeyboard.mockReset(); showKeyboard.mockResolvedValue(undefined); focusOnOpen.attachKeyboardAsk(ask); });

describe('STORY-014 the keyboard of "No, change it"', () => {
  it('STORY-014 the keyboard is asked for when the field is laid out, exactly once: a later layout asks nothing', async () => {
    await open();
    expect(ask).not.toHaveBeenCalled();
    layOut(); layOut();
    await draw();
    layOut(); // the field grows
    expect(ask).toHaveBeenCalledTimes(1);
    expect(focus, 'the focus is the native side\'s to give').not.toHaveBeenCalled();
  });
  it('STORY-014 "Cancel" and open again asks again', async () => {
    for (const times of [1, 2]) {
      await open();
      layOut();
      expect(ask).toHaveBeenCalledTimes(times);
    }
  });
  it('STORY-014 without the native side the field is focused the ordinary way', async () => {
    focusOnOpen.attachKeyboardAsk(null);
    await open();
    layOut(); layOut();
    expect(focus).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 when the keyboard takes room, the sheet scrolls only as far as "Value" and its field need, never past their top; a sheet that grows is left alone', async () => {
    await open();
    const scrollTo = vi.fn();
    const find = (list: (Node | string)[]): Node | null => { for (const n of list) { if (typeof n === 'string') continue; if (n.type === 'ScrollView') return n; const f = find(n.children); if (f) return f; } return null; };
    const scroller = find(tree)!;
    (scroller.props.ref as { current: unknown }).current = { scrollTo };
    const holder = (list: (Node | string)[]): Node | null => { for (const n of list) { if (typeof n === 'string') continue; if (n.type === 'View' && n.props.collapsable === false && byTestId(n.children, 'review-change-value')) return n; const f = holder(n.children); if (f) return f; } return null; };
    (holder(tree)!.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: 90, height: 150 } } });
    const height = (h: number) => (scroller.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height: h } } });
    height(400);
    expect(scrollTo).not.toHaveBeenCalled();
    for (const [room, y] of [[300, 0], [170, 70], [120, 90]] as const) {
      height(room);
      expect(scrollTo, `room ${room}`).toHaveBeenLastCalledWith({ y, animated: false });
    }
    height(400);
    expect(scrollTo).toHaveBeenCalledTimes(3);
  });
  it('STORY-014 the app asks the native side with the field\'s tag; if that cannot be done, the field is focused the ordinary way', async () => {
    Index(); // attaches the native asking
    const lay = async (handle: { tag?: number }) => { await open(); (field().props.ref as { current: unknown }).current = { focus, ...handle }; (field().props.onLayout as () => void)(); await Promise.resolve(); await Promise.resolve(); };
    await lay({ tag: 7 });
    expect(showKeyboard).toHaveBeenLastCalledWith(7);
    expect(focus).not.toHaveBeenCalled();
    showKeyboard.mockRejectedValue(new Error('no such view'));
    await lay({ tag: 8 });
    expect(focus).toHaveBeenCalledTimes(1);
    await lay({});
    expect(showKeyboard).toHaveBeenCalledTimes(2);
    expect(focus).toHaveBeenCalledTimes(2);
  });
});
