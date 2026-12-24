// STORY-014 (design section 147), web: "Part of the row is hidden" stands directly under what was read; its place stays for this value and it is neither seen nor read while the row is whole. Made-up values.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const frame = vi.hoisted(() => ({ onHidden: null as null | ((h: boolean) => void) }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/review/ChangeValue.tsx', () => ({ ChangeValue: () => null }));
vi.mock('../src/review/Notices.tsx', () => ({ SaveNotices: () => null, Snack: () => <div data-testid="snack-slot" /> }));
vi.mock('../src/review/parts.tsx', () => ({ AiChip: () => null, MoreMenu: () => null, ReadBlock: () => <div data-testid="review-read" /> }));
vi.mock('../src/review/Frame.tsx', () => ({ ValueFrame: (p: { children: ReactNode; onHidden?: (h: boolean) => void }) => { frame.onHidden = p.onHidden ?? null; return <>{p.children}</>; } }));

const { CheckValue } = await import('../src/review/CheckValue.tsx');
const { HiddenLine } = await import('../src/review/HiddenLine.tsx');

const state = { problem: null, saving: false } as never;
const draw = (o: { canAnswer?: boolean; wide?: boolean } = {}) => renderSettled(<CheckValue state={state} store={{} as never} pictures={{} as never} value={{ id: 'v-1', origin: 'parser' } as never} docDate={null} personName="Asha" forName="Asha" canAnswer={o.canAnswer ?? true} online wide={o.wide ?? false} calm={false} footer={null} onBack={() => {}} />);
const ids = (list: (Node | string)[]): string[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(typeof n.props['data-testid'] === 'string' ? [n.props['data-testid'] as string] : []), ...ids(n.children)]));
// the helper looks for `testID`; on the web the id is `data-testid`
const find = (list: (Node | string)[], id: string): Node | null => { for (const n of list) { if (typeof n === 'string') continue; if (n.props['data-testid'] === id) return n; const f = find(n.children, id); if (f) return f; } return null; };

beforeEach(() => { resetRender(); frame.onHidden = null; });

describe('STORY-014 where "Part of the row is hidden" stands (web)', () => {
  it.each([[true, 'snack-slot'], [false, 'review-readonly']])('STORY-014 directly under the read block, above what follows (may answer: %s)', async (canAnswer, next) => {
    await draw({ canAnswer });
    frame.onHidden!(true);
    const order = ids(await draw({ canAnswer }));
    const at = order.indexOf('review-read');
    expect(order.slice(at, at + 2)).toEqual(['review-read', 'review-crop-hidden']);
    expect(order.indexOf(next)).toBeGreaterThan(at + 1);
  });
  it('STORY-014 in the wide layout the block does not hold it (it stays under the page buttons)', async () => {
    await draw({ wide: true });
    frame.onHidden!(true);
    expect(find(await draw({ wide: true }), 'review-crop-hidden')).toBeNull();
  });
  it('STORY-014 not there while the row is whole; once shown its place is kept, invisible (and so not read out)', async () => {
    let tree = await draw();
    expect(find(tree, 'review-crop-hidden')).toBeNull();
    frame.onHidden!(true); tree = await draw();
    expect(find(tree, 'review-crop-hidden')!.props.className).toBe('review-row-hidden');
    frame.onHidden!(false); tree = await draw();
    expect(find(tree, 'review-crop-hidden')!.props.className).toContain('review-row-hidden--kept');
  });
  it('STORY-014 the next value starts without the kept place', async () => {
    await renderSettled(<HiddenLine key="a" hidden />);
    resetRender();
    expect(find(await renderSettled(<HiddenLine key="b" hidden={false} />), 'review-crop-hidden')).toBeNull();
  });
});
