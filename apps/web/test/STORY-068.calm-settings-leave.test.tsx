// STORY-068 (CM-5, web): Calm Settings has "Leave the family" for a role that may leave, and nothing for anyone else.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { SettingsScreen } from '../src/SettingsScreen.tsx';
import { byId, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);

describe('STORY-068 CM-5 Calm Settings row', () => {
  it('STORY-068 CM-5 while the role is read, a Loading line takes the place of the rows below, and neither Leave the family nor Sign out is there to be tapped yet', () => {
    const html = render(<SettingsScreen uiMode="calm" roleLoading showLeave onSignOut={() => {}} />);
    expect(text(byId(html, 'settings-role-loading'))).toBe('Loading...');
    expect(byId(html, 'settings-leave')).toBeNull();
    expect(byId(html, 'signout-button')).toBeNull();
  });
  it('STORY-068 CM-5 the row says "Leave the family" and opens /family/leave', () => {
    const html = render(<SettingsScreen uiMode="calm" showLeave onSignOut={() => {}} />);
    expect(text(byId(html, 'settings-leave'))).toBe('Leave the family');
    expect(byId(html, 'settings-leave')?.attrs.href).toBe('/family/leave');
  });
  it('STORY-068 CM-5 it comes before "Sign out", and is not drawn unless asked for (owner, unknown role, Standard)', () => {
    const html = render(<SettingsScreen uiMode="calm" showLeave onSignOut={() => {}} />);
    expect(html.indexOf('settings-leave')).toBeLessThan(html.indexOf('signout-button'));
    expect(byId(render(<SettingsScreen uiMode="calm" onSignOut={() => {}} />), 'settings-leave')).toBeNull();
    expect(byId(render(<SettingsScreen />), 'settings-leave')).toBeNull();
  });
  it('STORY-068 CM-5 order of every control while the role loads and after: nothing that exists while loading changes place, and Back arrives with the rows below the placeholder', () => {
    const order = (html: string, ids: string[]) => ids.map((id) => [id, html.indexOf(`data-testid="${id}"`)] as const).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]).map(([id]) => id);
    const all = ['settings-look', 'settings-your-privacy', 'settings-role-loading', 'settings-leave', 'signout-button', 'settings-back'];
    const loading = render(<SettingsScreen uiMode="calm" roleLoading showLeave onSignOut={() => {}} />);
    expect(order(loading, all)).toEqual(['settings-look', 'settings-your-privacy', 'settings-role-loading']);
    const member = render(<SettingsScreen uiMode="calm" showLeave onSignOut={() => {}} />);
    expect(order(member, all)).toEqual(['settings-look', 'settings-your-privacy', 'settings-leave', 'signout-button', 'settings-back']);
    const owner = render(<SettingsScreen uiMode="calm" onSignOut={() => {}} />);
    expect(order(owner, all)).toEqual(['settings-look', 'settings-your-privacy', 'signout-button', 'settings-back']);
  });
});
