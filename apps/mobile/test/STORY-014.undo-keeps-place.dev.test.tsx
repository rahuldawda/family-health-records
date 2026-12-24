// STORY-014 (design section 152, finding 3): on "Check this value" the pinned bar keeps the message's size after the message has gone, until the next value, so the scroll above it does not move. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import type { Pictures } from '../src/review/pictures.ts';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({ AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null, Pressable: 'pressable', Text: 'text', View: 'view' }));
vi.mock('../src/kit.tsx', () => ({
  Screen: ({ footer }: { footer?: React.ReactNode }) => (footer === undefined ? null : <Host testID="pinned">{footer}</Host>),
  BackButton: () => null, Title: () => null, Banner: () => null, Body: () => null, Button: () => null,
  useColors: () => ({}), useScale: () => ({ calm: false, body: { fontSize: 18 }, label: { fontSize: 16 } }),
}));
vi.mock('../src/review/parts.tsx', () => ({ useCrop: () => ({ k: 'ready' }), CropPicture: () => null, AiChip: () => null }));
const { ValueFrame } = await import('../src/review/Frame.tsx');
// a host element for the renderer, typed so that JSX does not take it for the SVG one
const Host = 'view' as unknown as (p: { testID: string; children: React.ReactNode }) => null;

const snack = { kind: 'matches', undo: true, seq: 1, valueId: 'v0' } as ReviewState['snackbar'];
const screen = (snackbar: ReviewState['snackbar']) => renderSettled(
  <ValueFrame state={{ snackbar, focusSeq: 0, focus: 'title', progress: null } as unknown as ReviewState} store={{} as ReviewStore} pictures={{} as Pictures} value={{ id: 'v1', rawText: 'x', origin: 'text' } as unknown as ReviewValue} docDate={null} personName="Asha" title="t" titleId="t" bar={null} footer={null} onBack={() => {}}>{null}</ValueFrame>,
);
/** The row of the message as laid out: what it says and every style in it that takes room. */
const shape = (nodes: (Node | string)[]): unknown => nodes.map((n) => (typeof n === 'string' ? n : { type: n.type === 'pressable' ? 'view' : n.type, style: { ...Object.assign({}, ...[n.props.style].flat(3)), opacity: undefined }, children: shape(n.children) }));

beforeEach(() => resetRender());

describe('STORY-014 the message leaves its place behind', () => {
  it('STORY-014 nothing is pinned before the first answer', async () => {
    expect(byTestId(await screen(null), 'pinned')).toBeNull();
  });
  it('STORY-014 after it goes the pinned bar holds a copy of the same size, not seen, not read, not pressable', async () => {
    const before = byTestId(await screen(snack), 'pinned')!;
    const after = byTestId(await screen(null), 'pinned')!;
    expect(after).not.toBeNull();
    expect(shape(after.children)).toEqual(shape(before.children));
    const row = after.children[0] as Node;
    expect(row.props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', pointerEvents: 'none' });
    expect([row.props.style].flat(3)[0]).toMatchObject({ opacity: 0 });
    expect(byTestId(after.children, 'review-snackbar')).toBeNull();
    expect(byTestId(after.children, 'review-undo')).toBeNull();
    expect(textOf(after.children)).toContain('common.undo');
  });
});
