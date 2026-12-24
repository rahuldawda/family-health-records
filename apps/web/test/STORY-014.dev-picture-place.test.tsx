// STORY-014 (design section 155): "Bigger" and "Smaller" are there from the start, and the picture says it is in place only when it has been drawn and painted. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';
import type { CropState } from '../src/review/parts.tsx';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'page-image' }));
const { CropPicture } = await import('../src/review/parts.tsx');

const loading: CropState = { k: 'loading' };
const failed: CropState = { k: 'failed' };
const ready = { k: 'ready', crop: { src: 'data:image/png;base64,AA', width: 100, height: 20, row: { x: 0, y: 0, w: 1, h: 0.5 } } } as unknown as CropState;
let said: boolean[] = [];
const draw = (state: CropState) => renderSettled(<CropPicture state={state} alt="a" onRetry={() => {}} onSettled={(s) => said.push(s)} />);
const scroller = (nodes: (Node | string)[]): Node | null => { for (const n of nodes) { if (typeof n === 'string') continue; if (n.props.className === 'review-crop-scroll') return n; const f = scroller(n.children); if (f) return f; } return null; };
beforeEach(() => { resetRender(); said = []; });

describe('STORY-014 the picture and its buttons', () => {
  it('STORY-014 while loading, "Bigger" and "Smaller" are drawn and off, and nothing is in place', async () => {
    const tree = await draw(loading);
    for (const id of ['review-crop-bigger', 'review-crop-smaller']) expect(byTestId(tree, id)!.props['aria-disabled'], id).toBe(true);
    expect(said.at(-1)).toBe(false);
  });
  it('STORY-014 a ready picture is in place only once its image has loaded', async () => {
    const tree = await draw(ready);
    expect(said.at(-1)).toBe(false);
    (scroller(tree)!.props.onLoadCapture as () => void)();
    await draw(ready);
    expect(said.at(-1)).toBe(true);
  });
  it('STORY-014 a picture that failed has no buttons, and is in place after the paint', async () => {
    const tree = await draw(failed);
    expect(byTestId(tree, 'review-crop-bigger')).toBeNull();
    expect(said.at(-1)).toBe(true);
  });
  it('STORY-014 "Try again" takes it out of place until the new image has loaded', async () => {
    const first = await draw(ready); (scroller(first)!.props.onLoadCapture as () => void)(); await draw(ready);
    await draw(loading);
    expect(said.at(-1)).toBe(false);
    await draw(ready);
    expect(said.at(-1)).toBe(false);
  });
});
