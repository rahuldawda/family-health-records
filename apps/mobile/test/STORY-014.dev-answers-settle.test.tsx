// STORY-014 (design section 157): "Yes", "No" and "More" stay off until the value and everything about its picture have stood still for 700 ms; a press while off does nothing; no "Loading" words for that time. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender } from './helpers/mini-render.ts';
import type { CheckProps } from '../src/review/CheckValue.tsx';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
interface Told { onPicture: (k: 'loading' | 'ready' | 'failed') => void; onStill: (s: boolean) => void }
let frame: Told;
vi.mock('react-native', () => ({ AccessibilityInfo: {}, findNodeHandle: () => null, Modal: 'modal', Pressable: 'pressable', ScrollView: 'scrollview', Text: 'text', View: 'view', useWindowDimensions: () => ({ width: 360, height: 740, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ Body: 'body-kit', Button: 'button-kit', useColors: () => ({}), useScale: () => ({ calm: false, body: {}, label: {} }) }));
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => {} }));
vi.mock('../src/disabled-look.ts', () => ({ disabledBox: () => ({}) }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'page-image' }));
vi.mock('../src/RangeLine.tsx', () => ({ RangeLine: () => null }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: () => null, StatusChip: () => null }));
vi.mock('../src/review/Frame.tsx', () => ({ ValueFrame: (p: Told & { children: unknown; bar: unknown; after: unknown }) => { frame = p; return [p.children, p.bar, p.after]; } }));
vi.mock('../src/review/parts.tsx', () => ({ MoreMenu: 'more-menu', ReadBlock: () => null }));
vi.mock('../src/review/HiddenLine.tsx', () => ({ HiddenLine: () => null }));
vi.mock('../src/review/Notices.tsx', () => ({ SaveNotices: (p: { first: unknown }) => p.first ?? null, Snack: () => null }));
vi.mock('../src/review/ChangeValue.tsx', () => ({ ChangeValue: 'change-value' }));
const { CheckValue } = await import('../src/review/CheckValue.tsx');
const { useStill } = await vi.importActual<typeof import('../src/review/parts.tsx')>('../src/review/parts.tsx');

const answer = vi.fn(); const skip = vi.fn();
const props = { state: { saving: false, problem: null }, store: { answer, skip }, value: { origin: 'ocr' }, canAnswer: true, online: true, wide: false, calm: false } as unknown as CheckProps;
const draw = () => renderSettled(<CheckValue {...props} />);
beforeEach(() => { resetRender(); answer.mockClear(); });

describe('STORY-014 the answers', () => {
  it('STORY-014 picture there but not yet still: off, a press does nothing and is not kept, and no "Loading" words', async () => {
    await draw();
    frame.onPicture('ready');
    let tree = await draw();
    const yes = byTestId(tree, 'review-yes')!;
    expect(yes.props.disabled).toBe(true);
    expect(byTestId(tree, 'review-loading-reason')).toBeNull();
    (yes.props.onPress as () => void)();
    frame.onStill(true);
    tree = await draw();
    expect(byTestId(tree, 'review-yes')!.props.disabled).toBe(false);
    expect(answer).not.toHaveBeenCalled();
    (byTestId(tree, 'review-yes')!.props.onPress as () => void)();
    expect(answer).toHaveBeenCalledWith('matches');
    frame.onStill(false); // something moved again
    tree = await draw();
    expect(byTestId(tree, 'review-yes')!.props.disabled).toBe(true);
    expect(byTestId(tree, 'review-no')!.props.disabled).toBe(true);
  });
});

describe('STORY-014 useStill', () => {
  let said = false;
  function Probe({ place }: { place: string }) { said = useStill(place); return null; }
  const look = (place: string) => renderSettled(<Probe place={place} />);
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  it('STORY-014 still 700 ms after the value came or last moved, and not while it has just moved', async () => {
    await look('a'); expect(said).toBe(false);
    await wait(750); await look('a'); expect(said).toBe(true);
    await look('b'); expect(said).toBe(false);
    await wait(750); await look('b'); expect(said).toBe(true);
  });
});
