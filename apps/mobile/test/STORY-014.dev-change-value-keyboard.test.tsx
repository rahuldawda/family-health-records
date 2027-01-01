// STORY-014 (design section 162): in "No, change it" the value field stands in the native box that opens its keyboard; with the keyboard, "Value" is scrolled into view.
// Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal' }));
vi.mock('../modules/fhr-keyboard-inset/index.ts', () => ({ KeyboardInsetView: 'keyboard-measure', FocusOnOpenView: 'focus-on-open-view', ScrollOverFieldView: 'View' }));
vi.mock('../src/AppRoot.tsx', () => ({ AppRoot: 'View' }));
vi.mock('../src/BelowStatusBar.tsx', () => ({ BelowStatusBar: 'View' }));
vi.mock('../src/text-scale.tsx', () => ({ TextScaleProvider: 'View' }));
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
const open = async () => { resetRender(); await draw(); };
beforeEach(() => { focusOnOpen.attachFocusOnOpen(null); });

describe('STORY-014 the keyboard of "No, change it"', () => {
  it('STORY-014 the app puts the value field in the native box, which is told to open; JavaScript gives the field no focus', async () => {
    Index(); // attaches the native box
    await open();
    const find = (list: (Node | string)[]): Node | null => { for (const n of list) { if (typeof n === 'string') continue; if (typeof n.type === 'string' && n.type === 'focus-on-open-view') return n; const f = find(n.children); if (f) return f; } return null; };
    const box = find(tree)!;
    expect(box.props.open).toBe(true);
    expect(byTestId(box.children, 'review-change-value')).not.toBeNull();
    for (const prop of ['autoFocus', 'onLayout', 'ref']) expect(field().props[prop], prop).toBeUndefined();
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
});
