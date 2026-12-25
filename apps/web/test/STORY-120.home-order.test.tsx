// STORY-120 AC1, AC2 (web): the order of Home in both looks, and where Settings and "Sign out" are. DOM order is the focus order here (no tabindex moves anything). Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const slot = vi.hoisted(() => (name: string) => () => <div data-slot={name} />);
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: slot('show-doctor') }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: slot('emergency') }));
vi.mock('../src/home/SummarySlot.tsx', () => ({ SummarySlot: slot('summary') }));
vi.mock('../src/home/ValuesToCheckSlot.tsx', () => ({ ValuesToCheckSlot: slot('values-to-check') }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: slot('fab') }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: (p: { part: string }) => <div data-slot={`person-${p.part}`} />, PersonLoadState: slot('people-failed') }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: (c: unknown) => (c ? { status: 'error' } : null) }));
vi.mock('../src/summary/SummaryProvider.tsx', () => ({ useSummary: () => null }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: slot('footer') }));

const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');
const { MoreScreen } = await import('../src/MoreScreen.tsx');
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const marks = (html: string) => [...html.matchAll(/data-slot="([^"]+)"/g)].map((m) => m[1]);
const ids = (html: string) => [...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]);
const noop = () => {};
const choice = { resolve: () => ({ personId: null }) } as never;

describe('STORY-120 the order of Home (web)', () => {
  it('STORY-120 AC1 AC5 Standard: person button, Show Doctor, emergency card, what is said about the person, Values to check, then the results', () => {
    const html = render(<HomeScreen choice={choice} upload={<div data-slot="drop" />} />);
    expect(marks(html)).toEqual(['person-button', 'show-doctor', 'emergency', 'person-notices', 'people-failed', 'values-to-check', 'summary', 'fab', 'drop']);
  });
  it('STORY-120 AC1 AC5 Calm: the emergency card first, then what is said, Values to check, then the results', () => {
    const html = render(<CalmTab tab="home" status="empty" role="owner" choice={choice} personState={<div data-slot="people-failed" />} notices={<div data-slot="person-notices" />} review={() => <div data-slot="values-to-check" />} addReport={<div data-slot="fab" />} />);
    expect(marks(html)).toEqual(['emergency', 'person-notices', 'people-failed', 'values-to-check', 'summary', 'fab', 'footer']);
  });
  it('STORY-120 AC2 Standard Home has no Settings and no Sign out, also when the handlers are given', () => {
    const html = render(<HomeScreen onSignOut={noop} onOpenSettings={noop} />);
    expect(ids(html)).not.toContain('settings-open');
    expect(ids(html)).not.toContain('signout-button');
  });
  it('STORY-120 AC2 More has Settings', () => {
    expect(ids(render(<MoreScreen />))).toContain('more-settings');
  });
  it.each([['standard', false], ['standard', true], ['calm', false], ['calm', true]] as const)('STORY-120 AC2 Sign out is there once, under the group of Settings rows and last before Back (%s, may leave: %s)', (uiMode, showLeave) => {
    const html = render(<SettingsScreen uiMode={uiMode} showLeave={showLeave} onSignOut={noop} />);
    const [list, after] = html.split('</ul>');
    expect(ids(html).filter((id) => id === 'signout-button')).toHaveLength(1);
    expect(ids(list!)).not.toContain('signout-button');
    expect(ids(after!)).toEqual(['signout-button', 'settings-back']);
    const button = /<button[^>]*data-testid="signout-button"[^>]*>/.exec(html)?.[0];
    expect(button).toBeDefined();
    expect(button).not.toMatch(/tabindex|disabled/);
  });
});
