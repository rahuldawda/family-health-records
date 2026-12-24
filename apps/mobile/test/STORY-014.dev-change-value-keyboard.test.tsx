// STORY-014 (design section 162): in "No, change it" the value field asks for the focus only when it is laid out and the sheet's window has the focus, once per opening; with the keyboard, "Value" is scrolled into view.
// Made-up values only.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal' }));
vi.mock('../src/keyboard-safe.tsx', () => ({ KeyboardSafe: 'View' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: { fontSize: 16, lineHeight: 24 } }), Button: 'Pressable', Heading: 'Text' }));
vi.mock('../src/review/Notices.tsx', () => ({ SaveNotices: 'View' }));
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const focusOnOpen = await import('../src/focus-on-open.ts');

let lose: (() => void) | null = null;
const listen = (lost: () => void) => { lose = lost; return () => { lose = null; }; };
const value = { markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL' } as unknown as ReviewValue;
const sheet = <ChangeValue state={{ saving: false, problem: null } as unknown as ReviewState} store={{} as ReviewStore} value={value} online onClose={() => {}} />;
let tree: (Node | string)[] = [];
const draw = async () => { tree = await renderSettled(sheet); };
const field = () => byTestId(tree, 'review-change-value')!;
const focus = vi.fn();
function layOut() {
  (field().props.ref as { current: unknown }).current = { focus };
  (field().props.onLayout as () => void)();
}
const open = async () => { resetRender(); await draw(); };
beforeEach(() => { focus.mockClear(); lose = null; focusOnOpen.attachWindowBlur?.(listen); });

describe('STORY-014 the keyboard of "No, change it"', () => {
  it('STORY-014 laid out first: nothing until the sheet has the focus, then exactly once', async () => {
    await open();
    layOut();
    expect(focus, 'the sheet has no window focus yet').not.toHaveBeenCalled();
    lose?.(); await draw();
    expect(focus).toHaveBeenCalledTimes(1);
    layOut(); lose?.(); await draw(); // the field grows; the window loses the focus again
    expect(focus).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 the sheet has the focus first: asked when the field is laid out', async () => {
    await open();
    lose?.(); await draw();
    expect(focus).not.toHaveBeenCalled();
    layOut();
    expect(focus).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 "Cancel" and open again asks again', async () => {
    for (const times of [1, 2]) {
      await open();
      layOut(); lose?.(); await draw();
      expect(focus).toHaveBeenCalledTimes(times);
    }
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
  it('STORY-014 the app tells it when its window loses the focus', () => {
    expect(readFileSync(new URL('../app/index.tsx', import.meta.url), 'utf8')).toMatch(/AppState\.addEventListener\('blur'[\s\S]*attachWindowBlur\(windowBlur\)/);
  });
});
