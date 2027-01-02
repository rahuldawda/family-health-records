// Unit: the web home screen renders the catalogue keys (no DOM needed, server render).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n, pseudoLocalize } from '@fhr/i18n';
import { HomeScreen } from '../src/HomeScreen.tsx';

const render = (locale: string) =>
  renderToString(
    <I18nextProvider i18n={createI18n({ locale }).instance}>
      <HomeScreen />
    </I18nextProvider>,
  );

describe('STORY-093 web home screen', () => {
  it('STORY-093 renders one h1, "Home", without the app name again (STORY-122), and no "2 pages" test box', () => {
    const html = render('en-IN');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Home<\/h1>/);
    expect(html).not.toContain('Family Health Records');
    expect(html).toContain('data-testid="home-title"');
    expect(html).not.toContain('2 pages');
    expect(html).not.toContain('data-testid="home-pages"');
  });

  it('STORY-093 renders pseudo-localised text for en-XA', () => {
    const html = render('en-XA');
    expect(html).toContain(pseudoLocalize('Home'));
    expect(html).not.toMatch(/>Home</);
  });
});
