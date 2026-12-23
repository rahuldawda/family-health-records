// STORY-120 AC1, AC2 (Android): the order of Home in both looks, where Settings and "Sign out" are, and the old "2 pages" test box that a release build never shows. The order of the elements is the order TalkBack reads them. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const slot = vi.hoisted(() => (name: string) => () => <span data-slot={name} />);
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('../src/update/UpdateSlot.tsx', () => ({ UpdateSlot: slot('update') }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: slot('show-doctor') }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: slot('emergency') }));
vi.mock('../src/home/SummarySlot.tsx', () => ({ SummarySlot: slot('summary') }));
vi.mock('../src/home/ValuesToCheckSlot.tsx', () => ({ ValuesToCheckSlot: slot('values-to-check') }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: slot('fab'), fabReserve: () => 88 }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: (p: { part: string }) => <span data-slot={`person-${p.part}`} />, PersonLoadState: slot('people-failed'), WhoseLoaded: () => null }));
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
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('STORY-120 the order of Home (Android)', () => {
  it('STORY-120 AC1 AC5 Standard: update offer, person button, Show Doctor, emergency card, what is said about the person, the results, and the floating button last', () => {
    expect(marks(render(<HomeScreen choice={choice} />))).toEqual(['update', 'person-button', 'show-doctor', 'emergency', 'person-notices', 'people-failed', 'summary', 'values-to-check', 'fab']);
  });
  it('STORY-120 AC1 AC5 Calm: the emergency card first, then what is said, the results and "Add a report"', () => {
    const html = render(<CalmTab tab="home" status="empty" role="owner" choice={choice} personState={<span data-slot="people-failed" />} notices={<span data-slot="person-notices" />} review={() => <span data-slot="values-to-check" />} />);
    expect(marks(html)).toEqual(['update', 'emergency', 'person-notices', 'people-failed', 'summary', 'values-to-check', 'fab', 'footer']);
  });
  it('STORY-120 AC2 Standard Home has no Settings and no Sign out, also when the handlers are given', () => {
    const html = render(<HomeScreen onSignOut={noop} onOpenSettings={noop} />);
    expect(ids(html)).not.toContain('settings-open');
    expect(ids(html)).not.toContain('signout-button');
  });
  it('STORY-120 AC2 More has Settings', () => {
    expect(ids(render(<MoreScreen onFamily={noop} onActivity={noop} onSettings={noop} />))).toContain('more-settings');
  });
  it.each([['standard', false], ['standard', true], ['calm', false], ['calm', true]] as const)('STORY-120 AC2 Sign out is the last row of Settings (%s, may leave: %s)', (uiMode, leave) => {
    const html = render(<SettingsScreen uiMode={uiMode} onBack={noop} onOpenPrivacy={noop} onOpenAbout={noop} onOpenLook={noop} onSignOut={noop} onLeave={leave ? noop : undefined} enabled={false} explain={null} onToggle={noop} onOpenSystemSettings={noop} />);
    expect(ids(html).at(-1)).toBe('signout-button');
  });
  it('STORY-120 the "2 pages" test box is never in a release build', () => {
    vi.stubGlobal('__DEV__', false);
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '');
    expect(ids(render(<HomeScreen />))).not.toContain('home-pages');
  });
  it('STORY-120 the E2E build still has it, for the Android smoke flows', () => {
    vi.stubGlobal('__DEV__', false);
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '1');
    expect(ids(render(<HomeScreen />))).toContain('home-pages');
  });
});
