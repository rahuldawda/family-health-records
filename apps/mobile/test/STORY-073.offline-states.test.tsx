// STORY-073 (mobile): offline in the Calm shell until STORY-080 builds the cache. Nothing is saved on the phone, so the banner says the page needs a
// connection, a tab with nothing loaded says so, and coming back online reloads a failed load by itself.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { allById, byId, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { CalmShell } = await import('../src/CalmShell.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');
const { shouldReloadOnReconnect, tabStatus } = await import('../src/CalmHost.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};

describe('STORY-073 offline with nothing saved (mobile)', () => {
  it('STORY-073 the host banner says "Offline. This page needs a connection." with the cloud_off icon beside the words', () => {
    const html = render(<CalmShell tab="home" onTab={noop} onSettings={noop} online={false} offlineWords="page"><span /></CalmShell>);
    expect(text(byId(html, 'offline-banner'))).toBe('Offline. This page needs a connection.');
    expect(allById(html, 'calm-icon-cloud_off')).toHaveLength(1);
  });

  it('STORY-073 the shell alone keeps its designed words, "Showing what is saved on this phone."', () => {
    const html = render(<CalmShell tab="home" onTab={noop} onSettings={noop} online={false}><span /></CalmShell>);
    expect(text(byId(html, 'offline-banner'))).toBe('Offline. Showing what is saved on this phone.');
  });

  it('STORY-073 a tab with nothing loaded and no network says "Nothing saved on this phone yet", with no load error and no Try again', () => {
    const html = render(<CalmTab tab="reports" status="offline" role="member" online={false} />);
    expect(pageText(html)).toContain('Nothing saved on this phone yet');
    expect(pageText(html)).not.toMatch(/could not load|Try again/i);
    expect(allById(html, 'calm-retry')).toHaveLength(0);
  });

  it('STORY-073 offline turns a failed load into the offline state; online it stays the load error; a loaded tab stays empty', () => {
    expect(tabStatus(false, { k: 'error' })).toBe('offline');
    expect(tabStatus(true, { k: 'error' })).toBe('error');
    expect(tabStatus(undefined, { k: 'error' })).toBe('error');
    expect(tabStatus(false, { k: 'loading' })).toBe('loading');
    expect(tabStatus(false, { k: 'ok', role: 'member' })).toBe('empty');
  });

  it('STORY-073 going from offline to online after a failed load reloads by itself, and only then', () => {
    expect(shouldReloadOnReconnect(false, true, { k: 'error' })).toBe(true);
    expect(shouldReloadOnReconnect(false, undefined, { k: 'error' })).toBe(true);
    expect(shouldReloadOnReconnect(true, true, { k: 'error' })).toBe(false);
    expect(shouldReloadOnReconnect(false, false, { k: 'error' })).toBe(false);
    expect(shouldReloadOnReconnect(false, true, { k: 'ok', role: 'member' })).toBe(false);
    expect(shouldReloadOnReconnect(false, true, { k: 'loading' })).toBe(false);
  });
});
