// STORY-110 design contract 2b (web): joining was refused because this page holds a replaced consent text. The wiring is read from the source.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { JoinOutdatedScreen } from '../src/JoinOutdatedScreen.tsx';
import { byId, text } from './helpers/html.ts';

const render = (online = true) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><JoinOutdatedScreen online={online} onReload={() => {}} onBack={() => {}} /></I18nextProvider>);
const id = (html: string, testId: string) => { const el = byId(html, testId); return el ? text(el) : null; };

describe('STORY-110 2b joining refused (web)', () => {
  it('STORY-110 2b says the invite was not used and how to go on, never "Try again"', () => {
    const html = render();
    expect(id(html, 'update-needed-title')).toBe('This page needs an update');
    expect(id(html, 'update-needed-not-joined')).toBe('You have not joined yet. Your invite was not used.');
    expect(id(html, 'update-needed-body')).toBe('We changed our privacy policy. This page does not have the new text. Load the page again, then open your invite link again.');
    expect(id(html, 'update-needed-link')).toBe('The link is in the message your family sent you.');
    expect(id(html, 'update-needed-get')).toBe('Load the page again');
    expect(id(html, 'update-needed-help')).toBe('If this does not help, ask the person who invited you.');
    expect(id(html, 'update-needed-back')).toBe('Back');
    expect(html).not.toContain('Try again');
    for (const absent of ['update-needed-signout', 'consent-again-family', 'consent-again-data']) expect(byId(html, absent), absent).toBeNull();
  });
  it('STORY-110 2b offline: the main button is off and says why', () => {
    expect(render(false)).toContain('aria-disabled="true"');
    expect(render(false)).toContain('Needs a connection');
  });
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  it('STORY-110 2b the button loads the start page, not /join', () => {
    expect(app).toMatch(/<JoinOutdatedScreen online=\{online\} onReload=\{\(\) => location\.assign\('\/'\)\} onBack=\{leaveInvite\} \/>/);
  });
});
