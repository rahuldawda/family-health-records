// STORY-014 (design section 147), Android: "Part of the row is hidden" stands directly under what was read; its place stays for this value and TalkBack does not read it while the row is whole. Made-up values.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const frame = vi.hoisted(() => ({ onHidden: null as null | ((h: boolean) => void) }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', AccessibilityInfo: {}, findNodeHandle: () => null, useWindowDimensions: () => ({ width: 320, height: 640, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: {} }), Body: 'Text', Button: 'Pressable' }));
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => {} }));
vi.mock('../src/review/ChangeValue.tsx', () => ({ ChangeValue: 'View' }));
vi.mock('../src/review/Notices.tsx', () => ({ SaveNotices: 'View' }));
vi.mock('../src/review/parts.tsx', () => ({ MoreMenu: 'View', ReadBlock: () => createElement('View', { testID: 'review-read' }) }));
vi.mock('../src/review/Frame.tsx', () => ({ ValueFrame: (p: { children: ReactNode; onHidden?: (h: boolean) => void }) => { frame.onHidden = p.onHidden ?? null; return <>{p.children}</>; } }));

const { CheckValue } = await import('../src/review/CheckValue.tsx');
const { HiddenLine } = await import('../src/review/HiddenLine.tsx');

const state = { problem: null, saving: false } as never;
const draw = (canAnswer = true) => renderSettled(<CheckValue state={state} store={{} as never} pictures={{} as never} value={{ id: 'v-1' } as never} docDate={null} personName="Asha" forName="Asha" canAnswer={canAnswer} online footer={null} onBack={() => {}} />);
const ids = (list: (Node | string)[]): string[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(typeof n.props.testID === 'string' ? [n.props.testID] : []), ...ids(n.children)]));

beforeEach(() => resetRender());

describe('STORY-014 where "Part of the row is hidden" stands (Android)', () => {
  it.each([[true, 'review-question'], [false, 'review-readonly']])('STORY-014 directly under the read block, above what follows (may answer: %s)', async (may, next) => {
    await draw(may);
    frame.onHidden!(true);
    const tree = await draw(may);
    const order = ids(tree);
    expect(order.slice(order.indexOf('review-read'), order.indexOf('review-read') + 3)).toEqual(['review-read', 'review-crop-hidden', next]);
  });
  it('STORY-014 not there while the row is whole; once shown its place is kept, unseen and unread', async () => {
    let tree = await draw();
    expect(byTestId(tree, 'review-crop-hidden')).toBeNull();
    frame.onHidden!(true); tree = await draw();
    expect(byTestId(tree, 'review-crop-hidden')!.props).toMatchObject({ accessibilityElementsHidden: false, importantForAccessibility: 'auto' });
    frame.onHidden!(false); tree = await draw();
    const kept = byTestId(tree, 'review-crop-hidden')!.props as { style: unknown[] };
    expect(kept).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
    expect(Object.assign({}, ...kept.style.flat())).toMatchObject({ opacity: 0 });
  });
  it('STORY-014 the next value (a new screen) starts without the kept place', async () => {
    await renderSettled(<HiddenLine key="a" hidden />);
    resetRender();
    expect(byTestId(await renderSettled(<HiddenLine key="b" hidden={false} />), 'review-crop-hidden')).toBeNull();
  });
});
