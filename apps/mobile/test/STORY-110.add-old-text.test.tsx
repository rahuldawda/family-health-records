// STORY-110 design contract 2a (Android). "Download the new version" needs STORY-089, so no main button is drawn yet. FamilyFlow needs native modules, so its wiring is read from the source.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { by } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { PersonNotAddedScreen } = await import('../src/PersonNotAddedScreen.tsx');

const render = (isOwner: boolean) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><PersonNotAddedScreen name="Nani" isOwner={isOwner} onBack={() => {}} /></I18nextProvider>);

describe('STORY-110 2a a refused consent text (Android)', () => {
  it('STORY-110 2a says that nothing was saved, what to do, and only "Back"', () => {
    const html = render(false);
    for (const words of ['This app needs an update', 'Nothing was saved. Nani was not added.', 'We changed the consent text for adding a person. This version of the app does not have the new text. Install the new version, then add Nani again.', 'Ask the person who invited you for the new version.']) expect(html).toContain(words);
    expect(by(html, 'update-needed-back')).toBeDefined();
    expect(by(html, 'update-needed-get')).toBeUndefined();
    expect(html).not.toContain('Try again');
    expect(render(true)).not.toContain('Ask the person who invited you');
  });
  const flow = readFileSync(new URL('../src/FamilyFlow.tsx', import.meta.url), 'utf8');
  it('STORY-110 2a only consent_outdated opens it (a text that was replaced; consent_missing keeps "try again"), and system Back goes to the Family list', () => {
    expect(flow).toMatch(/r\.code === 'consent_outdated'\) \{ if \(stillHere\(\)\) go\(\{ k: 'outdated', name: d\.full_name \}\);/);
    expect(flow).toMatch(/if \(step\.k === 'outdated'\) \{ toList\(\); return; \}/);
  });
});
