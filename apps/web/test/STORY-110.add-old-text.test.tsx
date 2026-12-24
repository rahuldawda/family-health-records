// STORY-110 design contract 2a (web): a person was not added because the consent text is out of date. The wiring from FamilyFlow is in e2e/web/STORY-110-add-person-old-text.spec.ts.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { PersonNotAddedScreen } from '../src/PersonNotAddedScreen.tsx';
import { byId, text } from './helpers/html.ts';

const render = (isOwner: boolean, online = true) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><PersonNotAddedScreen name="Nani" isOwner={isOwner} online={online} onReload={() => {}} onBack={() => {}} /></I18nextProvider>);
const id = (html: string, testId: string) => { const el = byId(html, testId); return el ? text(el) : null; };

describe('STORY-110 2a a refused consent text (web)', () => {
  it('STORY-110 2a says that nothing was saved and offers to load the page again, never "Try again"', () => {
    const html = render(false);
    expect(id(html, 'update-needed-title')).toBe('This page needs an update');
    expect(id(html, 'update-needed-not-saved')).toBe('Nothing was saved. Nani was not added.');
    expect(id(html, 'update-needed-body')).toBe('We changed the consent text for adding a person. This page does not have the new text. Load the page again, then add Nani again.');
    expect(id(html, 'update-needed-get')).toBe('Load the page again');
    expect(id(html, 'update-needed-help')).toBe('If this does not help, ask the person who invited you.');
    expect(id(html, 'update-needed-back')).toBe('Back');
    expect(html).not.toContain('Try again');
    for (const absent of ['update-needed-signout', 'consent-again-family', 'consent-again-data']) expect(byId(html, absent), absent).toBeNull();
  });
  it('STORY-110 2a no help line for the owner; offline the main button says why it is off', () => {
    expect(byId(render(true), 'update-needed-help')).toBeNull();
    const off = render(true, false);
    expect(off).toContain('aria-disabled="true"');
    expect(off).toContain('Needs a connection');
  });
});
