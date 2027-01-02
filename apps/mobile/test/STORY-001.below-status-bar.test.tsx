// STORY-001 (design review of the first version, a strip over the page): the phone's status bar covers nothing of the app. With a bar of 48 dp every screen starts below it, once, and so do the windows that can fill
// the phone (a value to correct, a page of the report, "Change this value" with the keyboard open). Plain Node, no device: the places are the paddings from the top of the window down. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactElement, type ReactNode } from 'react';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const BAR = 48;
const app = vi.hoisted(() => ({ screen: null as unknown }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', TouchableWithoutFeedback: 'View',
  StyleSheet: { create: <T,>(s: T) => s, flatten: (s: unknown) => s, absoluteFill: {}, hairlineWidth: 1 }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }),
  AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {}, isScreenReaderEnabled: async () => false }, findNodeHandle: () => null, Platform: { OS: 'android' }, BackHandler: { addEventListener: () => ({ remove: () => {} }) },
}));
vi.mock('react-native-safe-area-context', async () => {
  const { createContext } = await vi.importActual<typeof import('react')>('react');
  const { hooks } = await import('./helpers/mini-render.ts');
  const SafeAreaInsetsContext = createContext({ top: 48, bottom: 24, left: 3, right: 5 });
  return { SafeAreaInsetsContext, useSafeAreaInsets: () => hooks.useContext(SafeAreaInsetsContext as never) };
});
vi.mock('react-native-svg', () => ({ default: 'Svg', Svg: 'Svg', Path: 'Path', Rect: 'Rect', G: 'G', Circle: 'Circle' }));
vi.mock('../modules/fhr-keyboard-inset/index.ts', () => ({ KeyboardInsetView: 'keyboard-measure', FocusOnOpenView: 'View', ScrollOverFieldView: 'View' }));
vi.mock('../src/update/useUpdateCheck.ts', () => ({ useUpdateCheck: () => {} }));
vi.mock('../src/AppRoot.tsx', () => ({ AppRoot: () => app.screen }));
vi.mock('../src/reports/ReportPageHost.tsx', () => ({ ReportPageHost: () => createElement('page', { testID: 'page' }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {} }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/parts.tsx', () => ({ CropPicture: 'View', useCrop: () => ({ k: 'loading' }) }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'View' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { read: () => new Promise(() => {}) } }));

const { default: Index } = await import('../app/index.tsx');
const { useSafeAreaInsets } = await import('react-native-safe-area-context');
const { WithTabs } = await import('../src/WithTabs.tsx');
const { Screen } = await import('../src/kit.tsx');
const { UploadFrame } = await import('../src/upload/frame.tsx');
const { WhoseCard } = await import('../src/emergency/WhoseCard.tsx');
const { SeeOnReport } = await import('../src/reports/SeeOnReport.tsx');
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const { CorrectionSheet } = await import('../src/corrections/CorrectionSheet.tsx');
const { color, gapPhone: gap, space } = await import('@fhr/ui');

const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s && typeof s === 'object' ? (s as Record<string, unknown>) : {});
const above = (tree: (Node | string)[], id: string, chain: Node[] = []): Node[] | null => {
  for (const n of tree) { if (typeof n === 'string') continue; if (n.props.testID === id) return chain; const f = above(n.children, id, [...chain, n]); if (f) return f; }
  return null;
};
/** how far from the top of its window an element starts, by the paddings around it; a Modal is a window of its own. `rest` leaves out what scrolls away with the page. */
const startOf = (tree: (Node | string)[], id: string) => {
  const chain = above(tree, id); if (!chain) throw new Error(`no ${id}`);
  const inWindow = chain.slice(chain.map((n) => n.type).lastIndexOf('Modal') + 1);
  const pad = (style: unknown) => { const s = flat(style); return Number(s.paddingTop ?? s.padding ?? 0); };
  const scroll = inWindow.findIndex((n) => n.type === 'ScrollView');
  const sum = (list: Node[]) => list.reduce((y, n) => y + pad(n.props.style), 0);
  return { rest: sum(inWindow) + inWindow.reduce((y, n) => y + pad(n.props.contentContainerStyle), 0), scrollArea: scroll < 0 ? null : sum(inWindow.slice(0, scroll)) };
};
const draw = (screen: ReactNode) => { app.screen = screen; return renderSettled(createElement(Index)); };
const body = createElement('body', { testID: 'body' });

beforeEach(() => { resetRender(); });

describe('STORY-001 the app starts below the status bar (Android, edge to edge)', () => {
  it('STORY-001 the area behind the bar has the page colour, and the screens read a top inset of 0 with the other sides as they are', async () => {
    let seen: unknown;
    const Probe = () => { seen = useSafeAreaInsets(); return body; };
    const tree = await draw(createElement(Probe));
    const frame = above(tree, 'body')!.find((n) => flat(n.props.style).paddingTop === BAR)!;
    expect(flat(frame.props.style)).toMatchObject({ flex: 1, backgroundColor: color.light.surface });
    expect(seen).toEqual({ top: 0, bottom: 24, left: 3, right: 5 });
  });
  it('STORY-001 the offline banner of the Standard frame, which has no inset of its own, stands below the bar', async () => {
    const tree = await draw(<WithTabs current="home" go={() => {}} online={false}>{body}</WithTabs>);
    expect(startOf(tree, 'offline-banner').rest).toBe(BAR + space[2] + space[4]); // its words: the gap above the box and the box's own padding
  });
  it('STORY-001 so does "Whose card?" of the emergency card, which has none either', async () => {
    const tree = await draw(<WhoseCard rows={[]} look="standard" onOpen={() => {}} onBack={() => {}} />);
    expect(startOf(tree, 'ec-whose-back').rest).toBe(BAR + gap.top);
  });
  it.each<[string, ReactElement, number]>([
    ['an ordinary screen', <Screen key="s">{body}</Screen>, gap.top],
    ['an upload screen', <UploadFrame key="u">{body}</UploadFrame>, gap.top],
  ])('STORY-001 %s leaves the bar once, not twice, and its scroll area starts below it: what is scrolled up or scrolled to is never behind the clock', async (_name, screen, room) => {
    expect(startOf(await draw(screen), 'body')).toEqual({ rest: BAR + room, scrollArea: BAR });
  });
  it('STORY-001 the page of the report, a window of its own, starts below the bar', async () => {
    const tree = await draw(<SeeOnReport documentId="d" pageNo={1} valueId={null} api={{} as never} token={async () => null} online onClose={() => {}} />);
    expect(startOf(tree, 'page').rest).toBe(BAR);
  });
  it('STORY-001 the value to correct, a window of its own, starts below the bar', async () => {
    const tree = await draw(<CorrectionSheet valueId="v" personName="Asha" token={async () => null} online corrected={false} onClose={() => {}} onSaved={() => {}} onRefused={() => {}} />);
    expect(flat(byTestId(tree, 'value-sheet')!.props.style).paddingTop).toBe(BAR + space[2]);
  });
  it('STORY-001 "Change this value", which takes all the room above the keyboard, ends below the bar', async () => {
    const value = { id: 'v1', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', rawText: 'LDL 142' } as never;
    const tree = await draw(<ChangeValue state={{ saving: false, problem: null } as never} store={{} as never} value={value} online onClose={() => {}} />);
    expect(flat(byTestId(tree, 'review-change')!.props.style).maxHeight).toBe('100%'); // of the room its parent leaves
    expect(startOf(tree, 'review-change').rest).toBe(BAR);
  });
});
