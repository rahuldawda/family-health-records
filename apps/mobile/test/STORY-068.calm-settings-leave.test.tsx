// STORY-068 (CM-5, mobile): Calm Settings has "Leave the family" for a role that may leave, and nothing for anyone else.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const lock = { enabled: false, explain: null, onToggle: noop, onOpenSystemSettings: noop };

describe('STORY-068 CM-5 Calm Settings row', () => {
  it('STORY-068 CM-5 while the role is read, a Loading line takes the place of the rows below, and neither Leave the family nor Sign out is there to be tapped yet', () => {
    const html = render(<SettingsScreen {...lock} uiMode="calm" roleLoading onBack={noop} onOpenPrivacy={noop} onLeave={noop} onSignOut={noop} />);
    expect(text(byId(html, 'settings-role-loading'))).toBe('Loading...');
    expect(byId(html, 'settings-leave')).toBeNull();
    expect(byId(html, 'signout-button')).toBeNull();
  });
  it('STORY-068 CM-5 the row has its icon, like Your privacy', () => {
    const html = render(<SettingsScreen {...lock} uiMode="calm" onBack={noop} onOpenPrivacy={noop} onLeave={noop} />);
    expect(text(byId(html, 'settings-leave'))).toContain('→');
  });
  it('STORY-068 CM-5 the row says "Leave the family", before "Sign out"', () => {
    const html = render(<SettingsScreen {...lock} uiMode="calm" onBack={noop} onOpenPrivacy={noop} onLeave={noop} onSignOut={noop} />);
    expect(text(byId(html, 'settings-leave'))).toContain('Leave the family');
    expect(html.indexOf('settings-leave')).toBeLessThan(html.indexOf('signout-button'));
  });
  it('STORY-068 CM-5 no row without onLeave (owner, unknown role, Standard)', () => {
    expect(byId(render(<SettingsScreen {...lock} uiMode="calm" onBack={noop} onOpenPrivacy={noop} onSignOut={noop} />), 'settings-leave')).toBeNull();
  });
});
