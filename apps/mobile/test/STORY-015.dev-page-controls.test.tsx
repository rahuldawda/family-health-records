// STORY-015 (S5-B10 on Android, design review of 97bd3868): the framed row is brought into view when the page first shows, a press on Bigger does not scroll away from the button,
// and "Size" sits on the buttons' line. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ ScrollView: 'scroll', Text: 'text', View: 'view' }));
vi.mock('../src/kit.tsx', () => ({ BackButton: 'back', Body: 'body', Button: 'button', Screen: 'screen', Title: 'title', useColors: () => ({ onSurface: '#000' }), useScale: () => ({ calm: false, body: {} }) }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'footer' }));
vi.mock('../src/DocumentUpdateApp.tsx', () => ({ DocumentUpdateApp: 'update' }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'picture' }));
vi.mock('../src/reports/Pill.tsx', () => ({ Pill: 'pill' }));

const { ReportPage } = await import('../src/reports/ReportPage.tsx');

const all = (nodes: (Node | string)[]): Node[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [n, ...all(n.children)]));
const noop = () => {};

describe('STORY-015 the Android page controls', () => {
  it('STORY-015 the row is scrolled to while the page first shows, not after Bigger', async () => {
    const root = <ReportPage pageNo={1} pageCount={2} report={null} row={{ name: 'LDL', pageNo: 1, box: { x: 0.1, y: 0.5, w: 0.5, h: 0.05 } }} state={{ k: 'ready', uri: 'file:///p/a.png', privateDir: '/p' }} zoom={0} onBack={noop} onZoom={noop} onPage={noop} onRetry={noop} />;
    const tree = await renderSettled(root);
    const scrolled = vi.fn();
    (all(tree).find((n) => n.type === 'screen')!.props.scrollRef as { current: unknown }).current = { scrollTo: scrolled };
    const picture = () => all(tree).find((n) => n.type === 'view' && n.children.some((c) => typeof c !== 'string' && c.type === 'picture'))!;
    const laidOut = (height: number) => (picture().props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height } } });
    laidOut(400);
    laidOut(900); // the picture's real shape arrives
    expect(scrolled).toHaveBeenCalledTimes(2);
    (byTestId(tree, 'report-page-bigger')!.props.onPress as () => void)();
    laidOut(1800);
    expect(scrolled).toHaveBeenCalledTimes(2);
    // the size is for TalkBack: the eye sees it in the picture (STORY-122)
    const size = byTestId(tree, 'report-page-size')!;
    expect(size.props.accessibilityLiveRegion).toBe('polite'); expect(size.props.style).toMatchObject({ position: 'absolute', width: 1, height: 1 });
  });
});
