// STORY-096 AC4 (design review of S5-0b, Android): the error screen is drawn at the sizes of the look the person chose (Calm: larger), and the code sits in one Text with its label (a nested Text loses its testID on Android).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const seen: string[] = [];
vi.mock('../src/kit.tsx', async (orig) => {
  const real = await orig<typeof import('../src/kit.tsx')>();
  return { ...real, ScaleProvider: (p: { scale: string; children: React.ReactNode }) => { seen.push(p.scale); return <real.ScaleProvider scale={p.scale as never}>{p.children}</real.ScaleProvider>; } };
});
const { ErrorFallback, setErrorScale } = await import('../src/ErrorBoundary.tsx');
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);

describe('STORY-096 AC4 the error screen follows the look (Android)', () => {
  it('STORY-096 AC4 Calm draws the screen at the Calm scale, and Standard comes back', () => {
    seen.length = 0;
    setErrorScale('calm'); render(<ErrorFallback onRetry={() => {}} />);
    setErrorScale('standard'); render(<ErrorFallback onRetry={() => {}} />);
    expect(seen).toEqual(['calm', 'standard']);
  });
  it('STORY-096 AC4 the element with the test id error-code holds the label and the code as one text: "Reference code: sync_failed"', () => {
    const html = render(<ErrorFallback code="sync_failed" onRetry={() => {}} />).replace(/<!-- -->/g, '');
    expect(html).toMatch(/data-testid="error-code"[^>]*>Reference code: sync_failed</);
    expect(html.split('data-testid="error-code"').length - 1).toBe(1);
  });
});
