// STORY-110 design contract 2c (Android): while the app knows where the new version is (STORY-089), the "needs an update" places offer "Download the new version".
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import type { UpdateCheck } from '@fhr/core';
import { byId, text } from './helpers/html.ts';

const rn = vi.hoisted(() => ({ pressables: new Map<string, Record<string, unknown>>(), opened: [] as string[] }));
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const host = reactNativeStub as Record<string, (p: Record<string, unknown>) => ReactNode>;
  const extra: Record<string, unknown> = {
    Linking: { openURL: async (url: string) => { rn.opened.push(url); } },
    Pressable: (p: Record<string, unknown>) => { rn.pressables.set(String(p.testID), p); return createElement(host.TouchableOpacity!, p); },
  };
  return new Proxy(extra, { get: (t, k: string) => (k in t ? t[k] : host[k]), has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { updateStore } = await import('../src/update/store.ts');
const { UpdateNeededScreen } = await import('../src/UpdateNeededScreen.tsx');
const { PersonNotAddedScreen } = await import('../src/PersonNotAddedScreen.tsx');
const { JoinOutdatedScreen } = await import('../src/JoinOutdatedScreen.tsx');

const URL = 'https://example.test/app.apk';
const HELP = 'If this does not help, ask the person who invited you.';
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const said = (html: string, id: string) => { const el = byId(html, id); return el ? text(el) : null; };
const noop = () => {};
const screens = [
  ['2 needs an update', (online: boolean) => <UpdateNeededScreen familyCanSee={false} online={online} onDownload={noop} onDelete={noop} onSignOut={noop} onEmergency={noop} />, 'update-needed-signout'],
  ['2a a person was not added', (online: boolean) => <PersonNotAddedScreen name="Nani" isOwner={false} online={online} onBack={noop} />, 'update-needed-back'],
  ['2b joining refused', (online: boolean) => <JoinOutdatedScreen online={online} onBack={noop} />, 'update-needed-back'],
] as const;

beforeAll(async () => {
  const offer = { version: '1.4.0', downloadUrl: URL };
  updateStore.attach({ saved: async () => ({ offer, available: offer }), check: async () => offer, latest: async () => offer, dismiss: async () => {} } as unknown as UpdateCheck);
  await updateStore.refresh();
});

describe('STORY-110 2c "Download the new version" (Android)', () => {
  it.each(screens)('STORY-110 2c %s: the main button opens the download address, before the help line and the text button', (_name, el, last) => {
    const html = render(el(true));
    expect(said(html, 'update-needed-get')).toBe('Download the new version');
    expect(said(html, 'update-needed-help')).toBe(HELP);
    expect(html.indexOf('update-needed-get')).toBeLessThan(html.indexOf('update-needed-help'));
    expect(html.indexOf('update-needed-help')).toBeLessThan(html.indexOf(last));
    rn.opened.length = 0;
    (rn.pressables.get('update-needed-get')!.onPress as () => void)();
    expect(rn.opened).toEqual([URL]);
  });
  it.each(screens)('STORY-110 2c %s: offline the button is off, with "Needs a connection"', (_name, el) => {
    const html = render(el(false));
    expect(rn.pressables.get('update-needed-get')!.onPress).toBeUndefined();
    expect(html).toContain('Needs a connection');
  });
  it('STORY-110 2a the owner gets the button and no help line', () => {
    const html = render(<PersonNotAddedScreen name="Nani" isOwner online onBack={noop} />);
    expect(byId(html, 'update-needed-get')).not.toBeNull();
    expect(byId(html, 'update-needed-help')).toBeNull();
  });
});
