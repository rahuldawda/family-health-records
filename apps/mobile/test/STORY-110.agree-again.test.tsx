// STORY-110 AC1 AC7 AC13 AC17 (Android): the first "agree again" screen and "This app needs an update". The device flow is e2e/mobile/STORY-110-agree-again.yaml (not written yet).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ConsentFlowScreen } = await import('../src/ConsentFlowScreen.tsx');
const { UpdateNeededScreen } = await import('../src/UpdateNeededScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const again = (familyCanSee: boolean, withdrewBefore = false) => render(<ConsentFlowScreen textVersions={CONSENT_VERSIONS} memberCount={3} onClosed={noop} onAcknowledged={noop} onOpenPolicy={noop} again={{ familyCanSee, withdrewBefore, saving: false, error: null, online: true, onAgree: noop, onEmergency: noop, onDownload: noop, onDelete: noop }} />);
const id = (html: string, testId: string) => { const el = byId(html, testId); return el ? text(el) : null; };

describe('STORY-110 agree again, CN-1 (Android)', () => {
  it('STORY-110 AC1 AC13 AC17 says what changed, that the family can still see, what "Not now" does, and keeps the emergency card', () => {
    const html = again(true);
    expect(id(html, 'consent-step')).toBe('Step 1 of 3');
    expect(id(html, 'consent-again-title')).toBe('We changed our privacy policy');
    expect(id(html, 'consent-again-family')).toBe('Your family can still see your reports and details, as you agreed before.');
    expect(id(html, 'consent-again-not-now-line')).toBe('If you choose "Not now", you are signed out, and your records saved on this phone are removed. We ask again when you sign in.');
    expect(byId(html, 'consent-again-emergency')).not.toBeNull();
    expect(byId(html, 'consent-decline')).toBeNull();
  });
  it('STORY-110 AC17 when the family cannot see, only the family sentence is left out: the title stays', () => {
    const html = again(false);
    expect(byId(html, 'consent-again-title')).not.toBeNull();
    expect(byId(html, 'consent-again-family')).toBeNull();
  });
  it('STORY-110 AC17 for a person who withdrew before neither the title nor the family sentence is shown', () => {
    const html = again(false, true);
    expect(byId(html, 'consent-again-title')).toBeNull();
    expect(byId(html, 'consent-again-family')).toBeNull();
  });
});

describe('STORY-110 AC7 "This app needs an update" (Android)', () => {
  const update = (familyCanSee: boolean) => render(<UpdateNeededScreen onDownload={noop} onDelete={noop} familyCanSee={familyCanSee} onSignOut={noop} onEmergency={noop} />);
  it('STORY-110 AC7 it never asks for agreement: title, why, help, sign out and the emergency card', () => {
    const html = update(true);
    expect(id(html, 'update-needed-title')).toBe('This app needs an update');
    expect(id(html, 'update-needed-body')).toBe('We changed our privacy policy. This version of the app does not have the new text. Install the new version, then we ask you to read it and agree.');
    expect(id(html, 'update-needed-help')).toBe('Ask the person who invited you for the new version.');
    expect(byId(render(<UpdateNeededScreen isOwner onDownload={noop} onDelete={noop} familyCanSee onSignOut={noop} onEmergency={noop} />), 'update-needed-help')).toBeNull();
    expect(byId(html, 'update-needed-signout')).not.toBeNull();
    expect(byId(html, 'consent-again-emergency')).not.toBeNull();
    expect(html).not.toContain('consent-agree');
  });
  it('STORY-110 AC17 the family sentence only when the family can see', () => {
    expect(byId(update(true), 'consent-again-family')).not.toBeNull();
    expect(byId(update(false), 'consent-again-family')).toBeNull();
  });
});
