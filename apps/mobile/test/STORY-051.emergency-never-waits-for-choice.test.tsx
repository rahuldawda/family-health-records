// STORY-051 / STORY-058 (S5-B4, design High): the Home "Emergency card" button never waits for the people or the stored choice. It is drawn and opens while the choice is
// still loading, and after it failed to load (the failed state adds its own retry next to it, it does not replace it).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { createPersonChoice, type PersonChoicePort } from '@fhr/core';
import { allById, byId } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const never = <T,>() => new Promise<T>(() => {});
const port = (o: Partial<PersonChoicePort>): PersonChoicePort => ({ readPeople: never, readChoice: never, setPerson: async () => 'saved', setEveryone: async () => 'saved', clearUnavailable: async () => true, ...o });

describe('STORY-051 the emergency card button does not wait for the person choice', () => {
  it('STORY-051 while the people and the choice are still loading, Home has the Emergency card button and no person button', async () => {
    const choice = createPersonChoice(port({}));
    void choice.load();
    expect(choice.state().status).toBe('loading');
    const html = render(<HomeScreen choice={choice} onOpenEmergency={() => {}} />);
    expect(byId(html, 'home-emergency')).not.toBeNull();
    expect(byId(html, 'whose-button')).toBeNull();
  });
  it('STORY-051 after the people failed to load, Home has the Emergency card button next to the retry', async () => {
    const choice = createPersonChoice(port({ readPeople: async () => null, readChoice: async () => ({ person: null, reports: null, reportsEveryone: false }) }));
    await choice.load();
    expect(choice.state().status).toBe('error');
    const html = render(<HomeScreen choice={choice} online={false} onOpenEmergency={() => {}} />);
    expect(allById(html, 'home-emergency')).toHaveLength(1);
    expect(byId(html, 'whose-load-retry')).not.toBeNull();
  });
  it('STORY-051 Calm Home keeps the Emergency card button while the person state is showing a load failure', () => {
    const html = render(<CalmTab tab="home" status="empty" role="member" onOpenEmergency={() => {}} personState={<></>} />);
    expect(byId(html, 'home-emergency')).not.toBeNull();
  });
});
