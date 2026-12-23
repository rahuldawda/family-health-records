// STORY-089 (developer): the banner on Home, its two buttons, where it goes on a short screen, and the store behind it.
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import type { UpdateCheck } from '@fhr/core';

const rn = vi.hoisted(() => ({ window: { width: 360, height: 800, scale: 1, fontScale: 1 }, pressables: new Map<string, Record<string, unknown>>(), opened: [] as string[] }));
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const host = reactNativeStub as Record<string, (p: Record<string, unknown>) => ReactNode>;
  const extra: Record<string, unknown> = {
    useWindowDimensions: () => rn.window,
    Linking: { openURL: async (url: string) => { rn.opened.push(url); } },
    Pressable: (p: Record<string, unknown>) => { rn.pressables.set(String(p.testID), p); return createElement(host.TouchableOpacity!, p); },
  };
  return new Proxy(extra, { get: (t, k: string) => (k in t ? t[k] : host[k]), has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);

const { updateStore, createUpdateStore } = await import('../src/update/store.ts');
const { UpdateSlot, bannerAfterEmergency } = await import('../src/update/UpdateSlot.tsx');
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');

const URL = 'https://github.com/rahuldawda/family-health-records/releases/download/v1.4.0/family-health-records-1.4.0.apk';
const dismissed: string[] = [];
const fake = (offer: Awaited<ReturnType<UpdateCheck['check']>>): UpdateCheck => ({ check: async () => offer, dismiss: async (v) => { dismissed.push(v); } });
const render = (el: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const order = (html: string) => [...html.matchAll(/data-testid="(update-banner|home-title|home-emergency)"/g)].map((m) => m[1]);
const offer = async () => { updateStore.attach(fake({ version: '1.4.0', downloadUrl: URL })); await updateStore.refresh(); };
const short = () => { rn.window = { width: 320, height: 640, scale: 1, fontScale: 2 }; };
const calmHome = () => <CalmTab tab="home" status="empty" role="member" onOpenEmergency={() => {}} />;
const standardHome = () => <HomeScreen onOpenEmergency={() => {}} />;

beforeEach(async () => {
  rn.window = { width: 360, height: 800, scale: 1, fontScale: 1 };
  rn.pressables.clear(); rn.opened.length = 0; dismissed.length = 0;
  updateStore.attach(fake(null)); await updateStore.refresh();
});

describe('STORY-089 the banner', () => {
  it('STORY-089 AC4 nothing is drawn without an offer', () => {
    expect(render(standardHome())).not.toContain('update-');
    expect(render(calmHome())).not.toContain('update-');
  });
  it('STORY-089 AC3 says the version, with Download and Not now as buttons with a spoken name', async () => {
    await offer();
    const html = render(<UpdateSlot at="top" />);
    expect(html).toContain('Update available: version 1.4.0');
    for (const [id, name] of [['update-download', 'Download'], ['update-dismiss', 'Not now']] as const) {
      expect(rn.pressables.get(id)).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: name });
    }
  });
  it('STORY-089 AC3 Download opens the release download address', async () => {
    await offer();
    render(<UpdateSlot at="top" />);
    (rn.pressables.get('update-download')!.onPress as () => void)();
    expect(rn.opened).toEqual([URL]);
  });
  it('STORY-089 AC8 Not now hides it and remembers the version', async () => {
    await offer();
    render(<UpdateSlot at="top" />);
    (rn.pressables.get('update-dismiss')!.onPress as () => void)();
    await vi.waitFor(() => expect(dismissed).toEqual(['1.4.0']));
    expect(updateStore.offer()).toBeNull();
  });
  it('STORY-089 AC3 buttons are at least 48 dp, and 64 dp in Calm', async () => {
    await offer();
    const heights = () => ['update-download', 'update-dismiss'].map((id) => (rn.pressables.get(id)!.style as { minHeight: number }).minHeight);
    render(<UpdateSlot at="top" />);
    expect(heights()).toEqual([56, 48]);
    render(<UpdateSlot look="calm" at="top" />);
    expect(heights()).toEqual([64, 64]);
  });
});

describe('STORY-089 AC3 where the banner sits on Home', () => {
  it('STORY-089 AC3 at the top, above the title, in Standard and in Calm', async () => {
    await offer();
    expect(order(render(standardHome()))).toEqual(['update-banner', 'home-title', 'home-emergency']);
    expect(order(render(calmHome()))).toEqual(['update-banner', 'home-title', 'home-emergency']);
  });
  it('STORY-089 AC3 at 320x640 and 200% text it follows the emergency card, so the title and the card are not pushed down', async () => {
    short();
    await offer();
    expect(order(render(standardHome()))).toEqual(['home-title', 'home-emergency', 'update-banner']);
    expect(order(render(calmHome()))).toEqual(['home-title', 'home-emergency', 'update-banner']);
  });
  it('STORY-089 AC3 which screens count as short', () => {
    expect([bannerAfterEmergency(640, 2), bannerAfterEmergency(800, 2), bannerAfterEmergency(640, 1), bannerAfterEmergency(800, 1.3)]).toEqual([true, true, false, false]);
  });
  it('STORY-089 AC3 the Calm Reports and Trends tabs have no banner', async () => {
    await offer();
    expect(render(<CalmTab tab="reports" status="empty" role="member" />)).not.toContain('update-');
    expect(render(<CalmTab tab="trends" status="empty" role="member" />)).not.toContain('update-');
  });
});

describe('STORY-089 the store behind the banner', () => {
  it('STORY-089 AC3 tells its listeners only when what is shown changes', async () => {
    const store = createUpdateStore();
    const heard = vi.fn();
    store.subscribe(heard);
    await store.refresh(); // nothing attached yet
    store.attach(fake({ version: '1.4.0', downloadUrl: URL }));
    await store.refresh();
    await store.refresh();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(store.offer()?.version).toBe('1.4.0');
  });
});
