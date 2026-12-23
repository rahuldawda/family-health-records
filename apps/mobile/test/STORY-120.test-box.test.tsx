// STORY-120: the old "2 pages" test box of Home is never in a release build. A developer test (the Android smoke flows read the box in the E2E build). Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);

const { HomeScreen } = await import('../src/HomeScreen.tsx');
const html = () => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><HomeScreen /></I18nextProvider>);
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('STORY-120 the "2 pages" test box', () => {
  it('STORY-120 is never in a release build', () => {
    vi.stubGlobal('__DEV__', false);
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '');
    expect(html()).not.toContain('data-testid="home-pages"');
  });
  it('STORY-120 is in the E2E build, for the Android smoke flows', () => {
    vi.stubGlobal('__DEV__', false);
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '1');
    expect(html()).toContain('data-testid="home-pages"');
  });
});
