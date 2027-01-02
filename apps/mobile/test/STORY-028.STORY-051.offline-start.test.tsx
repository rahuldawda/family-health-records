// STORY-028 (contract S5-B8 section 4), STORY-051 AC3, STORY-073 (Android): the app starts without a connection. It says so, offers "Try again", has its tabs, and is drawn in the look the person chose. It reads nothing of the family.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const back = vi.hoisted(() => ({ on: [] as (() => boolean)[] }));
const win = vi.hoisted(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }));
vi.mock('react', async (real) => ({ ...(await real<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: i18n.t, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const own: Record<string, unknown> = {
    View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', useWindowDimensions: () => win,
    AccessibilityInfo: { isScreenReaderEnabled: async () => false, announceForAccessibility: () => {}, setAccessibilityFocus: () => {}, addEventListener: () => ({ remove: () => {} }) },
    BackHandler: { addEventListener: (_: string, f: () => boolean) => { back.on.push(f); return { remove: () => { back.on = back.on.filter((x) => x !== f); } }; } },
  };
  return new Proxy(stub, { get: (t, k: string) => own[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => ({ Svg: 'Svg', Path: 'Path', Rect: 'Rect', Circle: 'Circle', G: 'G', Line: 'Line', Defs: 'Defs', Pattern: 'Pattern', ClipPath: 'ClipPath' }));
const i18n = createI18n({ locale: 'en-IN' });
const { ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { OfflineStart } = await import('../src/offline/OfflineStart.tsx');

const opened = vi.fn(); const again = vi.fn();
let tree: (Node | string)[] = [];
let now: { look: 'calm' | 'standard'; online: boolean };
// as AppRoot draws it: the sizes of the look, the scale of the page
const draw = async () => { tree = await renderSettled(<LookSizes calm={now.look === 'calm'}><ScaleProvider scale="standard"><OfflineStart {...now} onOpenEmergency={opened} onRetry={again} /></ScaleProvider></LookSizes>); };
const start = async (look: 'calm' | 'standard', online = false) => { resetRender(); back.on = []; now = { look, online }; await draw(); };
const has = (id: string) => byTestId(tree, id) !== null;
const press = async (id: string) => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); (n.props.onPress as () => void)(); await draw(); };
/** The nearest element around the words that holds nothing else. */
const boxOf = (words: string) => { let box: Node | null = null; const walk = (list: (Node | string)[]) => { for (const n of list) if (typeof n !== 'string') { if (!box && n.type === 'View' && n.children.length === 1 && textOf([n]).trim() === words) { const only = n.children[0]!; if (typeof only !== 'string' && only.type === 'Text') box = n; } walk(n.children); } }; walk(tree); return box as Node | null; };
const says = () => textOf(tree).replace(/\s+/g, ' ').trim();

beforeEach(() => { win.fontScale = 1; opened.mockReset(); again.mockReset(); });

describe('STORY-028 STORY-051 a start without a connection, Standard', () => {
  it('STORY-028 STORY-051 Home says it once, offers "Try again", keeps the emergency card and has its tabs', async () => {
    await start('standard');
    expect(textOf([byTestId(tree, 'offline-banner')!])).toBe('Offline. This page needs a connection.'); expect(says()).not.toContain('Needs a connection');
    for (const id of ['home-title', 'home-emergency', 'summary-offline', 'summary-retry', 'tab-home', 'tab-reports', 'tab-trends', 'tab-family', 'disclaimer-footer']) expect(has(id), id).toBe(true);
    for (const id of ['whose-button', 'settings-open', 'calm-tab-home', 'home-results-loading', 'summary-loading']) expect(has(id), id).toBe(false);
    await press('summary-retry'); expect(again).toHaveBeenCalledTimes(1); expect(has('summary-retry')).toBe(true);
    await press('home-emergency'); expect(opened).toHaveBeenCalledTimes(1);
  });
  it('STORY-028 STORY-051 a tab opens its page, which says what it needs; Back leads to Home', async () => {
    await start('standard');
    for (const [tab, title] of [['reports', 'Reports'], ['trends', 'Trends'], ['family', i18n.t('family.list.title')]] as const) {
      await press(`tab-${tab}`);
      expect(textOf([byTestId(tree, `${tab}-title`)!])).toBe(title); expect(has('offline-banner')).toBe(true); expect(has('home-emergency')).toBe(false);
      again.mockReset(); await press('tab-retry'); expect(again).toHaveBeenCalledTimes(1);
      expect(back.on.at(-1)!()).toBe(true); await draw(); expect(has('home-title')).toBe(true);
    }
  });
  it('STORY-028 STORY-051 "Add" is there, switched off, and says why', async () => {
    await start('standard'); expect(byTestId(tree, 'add-report')!.props.accessibilityState).toMatchObject({ disabled: true });
    await press('add-report'); expect(textOf([byTestId(tree, 'add-report-reason')!])).toContain(i18n.t('upload.entryOffline'));
  });
  it('STORY-028 STORY-051 connected again, while the checks have no answer: no notice, and "Needs a connection" with "Try again" stays', async () => {
    await start('standard', true); expect(has('offline-banner')).toBe(false); expect(says()).toContain('Needs a connection'); expect(has('summary-retry')).toBe(true);
  });
});

describe('STORY-028 STORY-073 a start without a connection, Calm', () => {
  it.each([1, 2])('STORY-028 STORY-073 text at %s times: the Calm page, its three tabs, the emergency card and "Needs a connection"; no Settings, as before', async (fontScale) => {
    win.fontScale = fontScale; await start('calm');
    expect(textOf([byTestId(tree, 'offline-banner')!])).toBe('Offline. This page needs a connection.'); expect(textOf([byTestId(tree, 'summary-offline')!]).trim()).toBe('Needs a connection');
    for (const id of ['home-title', 'home-emergency', 'calm-tab-home', 'calm-tab-reports', 'calm-tab-trends']) expect(has(id), id).toBe(true);
    expect(says().match(/Needs a connection/g)).toHaveLength(1);
    for (const id of ['tab-home', 'settings-open', 'summary-retry', 'whose-button', 'home-results-loading']) expect(has(id), id).toBe(false);
    await press('home-emergency'); expect(opened).toHaveBeenCalledTimes(1);
  });
  it('STORY-028 STORY-073 large text: "Needs a connection" wraps beside its icon and stays in its box', async () => {
    win.fontScale = 2; await start('calm'); expect(boxOf('Needs a connection')?.props.style).toEqual({ flexShrink: 1 });
  });
  it('STORY-028 STORY-073 connected again, while the checks have no answer: "Try again" (64) as the contract says', async () => {
    await start('calm', true); const b = byTestId(tree, 'summary-retry')!; expect(b.props.style).toMatchObject({ minHeight: 64 }); await press('summary-retry'); expect(again).toHaveBeenCalledTimes(1);
  });
  it('STORY-028 STORY-073 Reports and Trends say that nothing is saved on the phone; Back leads to Home', async () => {
    await start('calm');
    for (const tab of ['reports', 'trends']) {
      await press(`calm-tab-${tab}`); expect(says()).toContain('Nothing saved on this phone yet'); expect(has('home-emergency')).toBe(false);
      expect(back.on.at(-1)!()).toBe(true); await draw(); expect(has('home-title')).toBe(true);
    }
  });
});

describe('STORY-051 STORY-080 nobody sees more than before (what "Try again" does: STORY-069.removed-screen)', () => {
  const source = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
  it('STORY-051 STORY-080 the page is handed no API, no token and no person', () => {
    const app = source('AppRoot.tsx'); const use = /<OfflineStart [^\n]*\/>/.exec(app)![0];
    expect(use).toBe("<OfflineStart look={offlineOnly?.look ?? 'standard'} online={online} onOpenEmergency={openCard} onRetry={() => setOfflineTry((n) => n + 1)} />");
    expect(source('offline/OfflineStart.tsx')).not.toMatch(/services|FamilyApi|familyApi|accessToken|PersonChoice|setScreen/);
  });
});
