// STORY-028 (developer test, Android): the Standard frame shows offline-banner when offline (contract S5-B8 section 4), and the content stays.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, idsOf, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { WithTabs } = await import('../src/WithTabs.tsx');
const draw = (online: boolean) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><WithTabs current="home" go={() => {}} online={online}><span data-testid="summary">drawn</span></WithTabs></I18nextProvider>);

describe('STORY-028 Standard Android Home offline banner', () => {
  it('STORY-028 offline: offline-banner has the web words, and an already drawn summary stays', () => {
    const h = draw(false);
    expect(text(byId(h, 'offline-banner'))).toBe('Offline. This page needs a connection.');
    expect(idsOf(h)).toContain('summary');
  });
  it('STORY-028 online: no offline-banner', () => {
    expect(idsOf(draw(true))).not.toContain('offline-banner');
  });
});
