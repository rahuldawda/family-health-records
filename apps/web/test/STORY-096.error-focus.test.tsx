// STORY-096 AC4 (design review of S5-0b, web): the error screen's heading is a PageTitle (it takes focus and names the tab), the code sits alone in its element with a label beside it, and Home's h1 can take focus after "Try again".
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ErrorFallback } from '../src/ErrorBoundary.tsx';
import { HomeScreen } from '../src/HomeScreen.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);

describe('STORY-096 AC4 the error screen and focus (web)', () => {
  it('STORY-096 AC4 the error heading is the focusable page title (tabindex -1), so the sentence is announced and the tab is named', () => {
    expect(render(<ErrorFallback onRetry={() => {}} />)).toMatch(/<h1[^>]*tabindex="-1"[^>]*data-testid="error-boundary"|<h1[^>]*data-testid="error-boundary"[^>]*tabindex="-1"/);
  });
  it('STORY-096 AC4 the code is alone in its element, with a label beside it', () => {
    const html = render(<ErrorFallback code="sync_failed" onRetry={() => {}} />);
    expect(html).toMatch(/data-testid="error-code"[^>]*>sync_failed</);
    expect(html).toContain('Reference code:');
  });
  it('STORY-096 AC4 Home\'s h1 can take focus (tabindex -1), the place a retry lands on', () => {
    expect(render(<HomeScreen />)).toMatch(/<h1[^>]*tabindex="-1"/);
  });
});
