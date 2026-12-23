// STORY-110 AC1 AC7 AC13 AC17 (web): the first "agree again" screen and "This page needs an update". CN-2, CN-3 and the save are in e2e/web/STORY-110-agree-again.spec.ts.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ConsentFlowScreen } from '../src/ConsentFlowScreen.tsx';
import { UpdateNeededScreen } from '../src/UpdateNeededScreen.tsx';
import { byId, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const again = (familyCanSee: boolean, note?: string, withdrewBefore = false) => render(<ConsentFlowScreen textVersions={CONSENT_VERSIONS} memberCount={3} note={note} onClosed={noop} onAcknowledged={noop} again={{ familyCanSee, withdrewBefore, saving: false, error: null, online: true, onAgree: noop, onDownload: noop, onDelete: noop }} />);
const id = (html: string, testId: string) => { const el = byId(html, testId); return el ? text(el) : null; };

describe('STORY-110 agree again, CN-1 (web)', () => {
  it('STORY-110 AC1 AC13 AC17 says what changed, that the family can still see, and offers "Not now" with what it does', () => {
    const html = again(true);
    expect(id(html, 'consent-step')).toBe('Step 1 of 3');
    expect(id(html, 'consent-again-title')).toBe('We changed our privacy policy');
    expect(id(html, 'consent-again-family')).toBe('Your family can still see your reports and details, as you agreed before.');
    expect(id(html, 'consent-again-why')).toBe('To keep using the app, please read these three pages and agree.');
    expect(id(html, 'consent-next')).toBe('Continue');
    expect(id(html, 'consent-not-now')).toBe('Not now');
    expect(id(html, 'consent-again-not-now-line')).toBe('If you choose "Not now", you are signed out. We ask again when you sign in.');
    expect(byId(html, 'consent-decline')).toBeNull();
  });
  it('STORY-110 AC17 when the family cannot see, only the family sentence is left out: the title stays', () => {
    const html = again(false);
    expect(byId(html, 'consent-again-title')).not.toBeNull();
    expect(byId(html, 'consent-again-family')).toBeNull();
  });
  it('STORY-110 AC17 for a person who withdrew before ("Keep my account") neither the title nor the two lines are shown', () => {
    const html = again(false, 'Your account is kept.', true);
    expect(byId(html, 'consent-again-title')).toBeNull();
    expect(byId(html, 'consent-again-family')).toBeNull();
    expect(byId(html, 'consent-again-why')).toBeNull();
    expect(id(html, 'consent-note')).toBe('Your account is kept.');
  });
});

describe('STORY-110 AC7 "This page needs an update" (web)', () => {
  const update = (familyCanSee: boolean) => render(<UpdateNeededScreen familyCanSee={familyCanSee} onDownload={noop} onDelete={noop} onReload={noop} onSignOut={noop} />);
  it('STORY-110 AC7 it never asks for agreement: title, why, load again, help and sign out', () => {
    const html = update(true);
    expect(id(html, 'update-needed-title')).toBe('This page needs an update');
    expect(id(html, 'update-needed-body')).toBe('We changed our privacy policy. This page does not have the new text. Load the page again, then we ask you to read it and agree.');
    expect(id(html, 'update-needed-get')).toBe('Load the page again');
    expect(id(html, 'update-needed-help')).toBe('If this does not help, ask the person who invited you.');
    expect(id(html, 'update-needed-signout')).toBe('Sign out');
    expect(html).not.toContain('consent-agree');
  });
  it('STORY-110 AC17 the family sentence only when the family can see', () => {
    expect(id(update(true), 'consent-again-family')).toBe('Your family can still see your reports and details, as you agreed before.');
    expect(byId(update(false), 'consent-again-family')).toBeNull();
  });
});

describe('STORY-110 AC12 offline (web)', () => {
  it('STORY-110 AC12 offline the two rows and the main button are off and say why', () => {
    const html = render(<UpdateNeededScreen familyCanSee online={false} onDownload={noop} onDelete={noop} onReload={noop} onSignOut={noop} />);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
    expect(html).toContain('Needs a connection');
  });
});
