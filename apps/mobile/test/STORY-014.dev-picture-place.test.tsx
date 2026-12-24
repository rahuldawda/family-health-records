// STORY-014 (design section 155): "Bigger" and "Smaller" are there from the start, and the picture says it is in place only when it has been drawn, laid out and painted. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';
import type { CropState } from '../src/review/parts.tsx';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({ Modal: 'modal', Pressable: 'pressable', ScrollView: 'scrollview', Text: 'text', View: 'view', useWindowDimensions: () => ({ width: 360, height: 740, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ Button: 'button-kit', useColors: () => ({}), useScale: () => ({ calm: false, body: {}, label: {} }) }));
vi.mock('../src/disabled-look.ts', () => ({ disabledBox: () => ({ borderStyle: 'dashed' }) }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'page-image' }));
vi.mock('../src/RangeLine.tsx', () => ({ RangeLine: () => null }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: () => null, StatusChip: () => null }));
const { CropPicture } = await import('../src/review/parts.tsx');

const loading: CropState = { k: 'loading' };
const failed: CropState = { k: 'failed' };
const ready = { k: 'ready', pic: { uri: 'file:///x', privateDir: 'file:///', width: 100, height: 20, row: { x: 0, y: 0, w: 1, h: 0.5 }, view: { crop: { x: 0, y: 0, w: 1, h: 1 }, row: { x: 0, w: 1 } } } } as unknown as CropState;
let said: boolean[] = [];
const draw = (state: CropState) => renderSettled(<CropPicture state={state} alt="a" onRetry={() => {}} onSettled={(s) => said.push(s)} />);
const find = (nodes: (Node | string)[], type: string): Node | null => { for (const n of nodes) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = find(n.children, type); if (f) return f; } return null; };
/** What the phone does for a picture: the box, the scroll area and its content are laid out, then the image says it has loaded. */
async function show() {
  let tree = await draw(ready);
  (byTestId(tree, 'review-crop')!.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { width: 300 } } });
  tree = await draw(ready);
  const s = find(tree, 'scrollview')!;
  (s.props.ref as (n: unknown) => void)({ scrollTo: () => {} });
  (s.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { width: 300 } } });
  (s.props.onContentSizeChange as (w: number) => void)(300);
  return draw(ready);
}
beforeEach(() => { resetRender(); said = []; });

describe('STORY-014 the picture and its buttons', () => {
  it('STORY-014 while loading, "Bigger" and "Smaller" are drawn and off, readable as disabled, and nothing is in place', async () => {
    const tree = await draw(loading);
    for (const id of ['review-crop-bigger', 'review-crop-smaller']) expect(byTestId(tree, id)!.props.accessibilityState, id).toEqual({ disabled: true });
    expect(said.at(-1)).toBe(false);
  });
  it('STORY-014 a ready picture is in place only once its image has loaded', async () => {
    const tree = await show();
    expect(said.at(-1)).toBe(false);
    (find(tree, 'page-image')!.props.onShown as () => void)();
    await draw(ready);
    expect(said.at(-1)).toBe(true);
  });
  it('STORY-014 a picture that failed has no buttons, and is in place after the paint', async () => {
    const tree = await draw(failed);
    expect(byTestId(tree, 'review-crop-bigger')).toBeNull();
    expect(said.at(-1)).toBe(true);
  });
});
