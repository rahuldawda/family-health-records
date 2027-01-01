// STORY-089 (developer): the banner on Home and About, its two buttons, what follows "Download", and the store behind it.
import { readFileSync } from 'node:fs';
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import type { UpdateCheck } from '@fhr/core';
import { size } from '@fhr/ui';

const rn = vi.hoisted(() => ({ window: { width: 360, height: 800, scale: 1, fontScale: 1 }, pressables: new Map<string, Record<string, unknown>>(), opened: [] as string[], noBrowser: false }));
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const host = reactNativeStub as Record<string, (p: Record<string, unknown>) => ReactNode>;
  const extra: Record<string, unknown> = {
    useWindowDimensions: () => rn.window,
    Linking: { openURL: async (url: string) => { if (rn.noBrowser) throw new Error('no activity'); rn.opened.push(url); } },
    Pressable: (p: Record<string, unknown>) => { rn.pressables.set(String(p.testID), p); return createElement(host.TouchableOpacity!, p); },
  };
  return new Proxy(extra, { get: (t, k: string) => (k in t ? t[k] : host[k]), has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);

const { updateStore, createUpdateStore } = await import('../src/update/store.ts');
const { UpdateSlot } = await import('../src/update/UpdateSlot.tsx');
const { AboutScreen } = await import('../src/disclaimer/AboutScreen.tsx');
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');

const NEXT = 'Your browser downloads a file. Open it to update. If your phone asks, allow your browser to install apps.';
const URL = 'https://github.com/rahuldawda/family-health-records/releases/download/v1.4.0/family-health-records-1.4.0.apk';
const dismissed: string[] = [];
type Offer = Awaited<ReturnType<UpdateCheck['check']>>;
const fake = (offer: Offer): UpdateCheck => ({ saved: async () => ({ offer: null, available: null }), check: async () => (offer && dismissed.includes(offer.version) ? null : offer), latest: async () => offer, dismiss: async (v) => { dismissed.push(v); } });
const render = (el: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const source = (f: string) => readFileSync(new globalThis.URL(f, import.meta.url), 'utf8');
const order = (html: string) => [...html.matchAll(/data-testid="(update-banner|home-title|home-emergency)"/g)].map((m) => m[1]);
const offer = async () => { updateStore.attach(fake({ version: '1.4.0', downloadUrl: URL })); await updateStore.refresh(); };
const about = () => <AboutScreen agreedOn={null} version="1.3.0" appName="App" licences="" onBack={() => {}} />;
const press = (id: string) => (rn.pressables.get(id)!.onPress as () => void)();
const calmHome = () => <CalmTab tab="home" status="empty" role="member" onOpenEmergency={() => {}} />;
const standardHome = () => <HomeScreen onOpenEmergency={() => {}} />;

beforeEach(async () => {
  rn.window = { width: 360, height: 800, scale: 1, fontScale: 1 };
  rn.pressables.clear(); rn.opened.length = 0; rn.noBrowser = false; dismissed.length = 0;
  // another version clears what an earlier test's "Download" left; then nothing is offered
  for (const other of [{ version: '0.0.1', downloadUrl: URL }, null]) { updateStore.attach(fake(other)); await updateStore.refresh(); }
});

describe('STORY-089 the banner', () => {
  it('STORY-089 AC4 nothing is drawn without an offer', () => {
    expect(render(standardHome())).not.toContain('update-');
    expect(render(calmHome())).not.toContain('update-');
  });
  it('STORY-089 AC3 says the version, with Download and Not now as buttons with a spoken name', async () => {
    await offer();
    const html = render(<UpdateSlot />);
    expect(html).toContain('Update available: version 1.4.0');
    for (const [id, name] of [['update-download', 'Download'], ['update-dismiss', 'Not now']] as const) {
      expect(rn.pressables.get(id)).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: name });
    }
  });
  it('STORY-089 AC3 Download opens the release download address', async () => {
    await offer();
    render(<UpdateSlot />);
    press('update-download');
    expect(rn.opened).toEqual([URL]);
  });
  it('STORY-089 AC3 after Download, both looks say what to do next, in a region TalkBack announces', async () => {
    await offer();
    expect(render(<UpdateSlot />)).not.toContain(NEXT);
    press('update-download');
    for (const look of ['standard', 'calm'] as const) expect(render(<UpdateSlot look={look} />)).toContain(NEXT);
    expect(render(<UpdateSlot />)).toContain('data-testid="update-next"');
    expect(source('../src/update/UpdateSlot.tsx')).toContain('<View accessibilityLiveRegion="polite" collapsable={false}>');
  });
  it('STORY-089 AC3 when the browser cannot open, the banner says so', async () => {
    await offer();
    render(<UpdateSlot />);
    rn.noBrowser = true;
    press('update-download');
    await vi.waitFor(() => expect(render(<UpdateSlot />)).toContain('We could not open this file. Try again.'));
    expect(render(<UpdateSlot />)).not.toContain(NEXT);
  });
  it('STORY-089 AC8 Not now hides it on Home and remembers the version; About still offers it', async () => {
    await offer();
    render(<UpdateSlot />);
    press('update-dismiss');
    await vi.waitFor(() => expect(dismissed).toEqual(['1.4.0']));
    await updateStore.refresh();
    expect(render(<UpdateSlot />)).toBe('');
    const html = render(about());
    expect(html).toContain('Update available: version 1.4.0');
    expect(html).toContain('data-testid="update-download"');
    expect(html).not.toContain('data-testid="update-dismiss"');
  });
  it('STORY-089 AC4 About offers nothing when there is nothing newer', () => {
    expect(render(about())).not.toContain('update-');
  });
  it('STORY-089 AC3 buttons are at least 48 dp, and 64 dp in Calm', async () => {
    await offer();
    const heights = () => ['update-download', 'update-dismiss'].map((id) => (rn.pressables.get(id)!.style as { minHeight: number }).minHeight);
    render(<UpdateSlot />);
    expect(heights()).toEqual([size.targetMain, size.target]);
    render(<UpdateSlot look="calm" />);
    expect(heights()).toEqual([64, 64]);
  });
});

describe('STORY-089 AC3 where the banner sits on Home', () => {
  it('STORY-089 AC3 at the top, above the title, in Standard and in Calm, at every size', async () => {
    await offer();
    rn.window = { width: 320, height: 640, scale: 1, fontScale: 2 };
    expect(order(render(standardHome()))).toEqual(['update-banner', 'home-title', 'home-emergency']);
    expect(order(render(calmHome()))).toEqual(['update-banner', 'home-title', 'home-emergency']);
    rn.window = { width: 360, height: 800, scale: 1, fontScale: 1 };
    expect(order(render(standardHome()))).toEqual(['update-banner', 'home-title', 'home-emergency']);
    expect(order(render(calmHome()))).toEqual(['update-banner', 'home-title', 'home-emergency']);
  });
  it('STORY-089 AC3 the Calm Reports and Trends tabs have no banner', async () => {
    await offer();
    expect(render(<CalmTab tab="reports" status="empty" role="member" />)).not.toContain('update-');
    expect(render(<CalmTab tab="trends" status="empty" role="member" />)).not.toContain('update-');
  });
});

describe('STORY-089 the store behind the banner', () => {
  it('STORY-089 AC3 the words after Download stay through a lost connection and go for a newer version', async () => {
    const store = createUpdateStore();
    const at = async (v: string | null) => { store.attach(fake(v ? { version: v, downloadUrl: URL } : null)); await store.refresh(); };
    await at('1.4.0');
    await store.download(URL, async () => {});
    await at(null);
    await at('1.4.0');
    expect(store.view().download).toBe('started');
    await at('1.5.0');
    expect(store.view().download).toBe('none');
  });
  it('STORY-089 AC3 tells its listeners only when what is shown changes', async () => {
    const store = createUpdateStore();
    const heard = vi.fn();
    store.subscribe(heard);
    await store.refresh(); // nothing attached yet
    store.attach(fake({ version: '1.4.0', downloadUrl: URL }));
    await store.refresh();
    await store.refresh();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(store.view().offer?.version).toBe('1.4.0');
  });
});
