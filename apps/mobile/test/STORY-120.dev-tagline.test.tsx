// STORY-120 (design Low): at large text Android leaves the tagline out, by the web's rule (a window of 14 em or less, the em following the text size), so it does not stand before the emergency card.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const size = vi.hoisted(() => ({ width: 360, fontScale: 1 }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub.tsx')).reactNativeStub as Record<string, unknown>;
  return new Proxy(stub, { get: (t, k: string) => (k === 'useWindowDimensions' ? () => ({ ...size, height: 800, scale: 1 }) : t[k]) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const i18n = createI18n({ locale: 'en-IN' }).instance;
const shown = (width: number, fontScale: number) => { Object.assign(size, { width, fontScale }); return renderToString(<I18nextProvider i18n={i18n}><HomeScreen /></I18nextProvider>).includes(renderToString(<>{i18n.t('home.tagline')}</>)); };

describe('STORY-120 the tagline on Android Home', () => {
  it.each([[360, 1, true], [320, 1.3, true], [320, 2, false], [360, 2, false], [320, 1.5, false], [800, 2, true]])('STORY-120 at width %i and text %f it is shown: %s', (width, fontScale, want) => {
    expect(shown(width, fontScale)).toBe(want);
  });
});
