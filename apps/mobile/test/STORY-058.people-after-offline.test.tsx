// STORY-058: after an offline cold start the person button comes back. The people are never read from the saved copy (nothing of the family is asked for there), so they are read
// when the checks made on reconnect have passed; and a read that could not be made shows a message with "Try again", never a Home that silently lacks the button.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { createPersonChoice, type PersonChoicePort } from '@fhr/core';
import { byId } from './helpers/html.ts';
import { choiceDue } from '../src/offline/cold-start.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { HomeScreen } = await import('../src/HomeScreen.tsx');

const app = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');

describe('STORY-058 when the people are read', () => {
  it('STORY-058 offline cold start, then back online: not in the saved copy, once on the Home that follows the checks', () => {
    let started = false;
    const reads: string[] = [];
    for (const [step, screen, savedCopy] of [['boot', 'gate', false], ['saved copy', 'home', true], ['checks', 'gate', false], ['home', 'home', false], ['again', 'home', false]] as const) {
      if (choiceDue({ screen, savedCopy, started })) { started = true; reads.push(step); }
    }
    expect(reads).toEqual(['home']);
  });
  it('STORY-058 the app asks that rule before it reads the people', () => {
    expect(app).toMatch(/choiceDue\(\{ screen, savedCopy: offlineOnly !== null, started: choiceStarted\.current \}\)\) \{ choiceStarted\.current = true; void choice\.load\(\); \}/);
  });
});

describe('STORY-058 Home when the people could not be read', () => {
  const never: PersonChoicePort = { readPeople: async () => null, readChoice: async () => null, setPerson: async () => 'saved', setEveryone: async () => 'saved', clearUnavailable: async () => true };
  it('STORY-058 says so and offers "Try again"', async () => {
    const choice = createPersonChoice(never);
    await choice.load();
    const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><HomeScreen choice={choice} onOpenEmergency={() => {}} /></I18nextProvider>);
    expect(byId(html, 'whose-load-state')).not.toBeNull();
    expect(byId(html, 'whose-load-retry')).not.toBeNull();
  });
});
