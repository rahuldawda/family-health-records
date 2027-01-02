import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { chooseAppearance, useAppearance } from './appearance.ts';
import { Choices } from './look/Choices.tsx';
import { ColourChoice } from './look/ColourChoice.tsx';
import { Icon } from './look/Icon.tsx';
import { PageTitle } from './Heading.tsx';
import { PageTop } from './look/PageTop.tsx';
import { navigate, onLinkClick } from './router.ts';
import type { SidebarAccount } from './Sidebar.tsx';

/** Settings on a laptop in the Standard look (STORY-133; components.md section 9): everything on one page. A colour, light or dark, and the size apply at once. The person's own look is the only thing that changes. */
export function LaptopSettings({ account, uiMode, onLook, phone = false }: { /** One column, and the way to Activity, which a laptop has in its sidebar. */ phone?: boolean; account: SidebarAccount | null; uiMode: UiMode; onLook: (mode: UiMode) => void }) {
  const { t } = useTranslation();
  const a = useAppearance();
  const failed = (group: 'palette' | 'mode') => <p role="status" className="look-settings__failed">{a.unsaved === group ? t('appearance.saveFailed') : null}</p>;
  const row = (path: string, id: string, words: string, danger = false) => <li><a className={danger ? 'look-line-row look-line-row--danger' : 'look-line-row'} href={path} data-testid={id} onClick={onLinkClick(path)}><span>{words}</span>{danger ? null : <Icon name="chevron-right" small />}</a></li>;
  return (
    <>
      <PageTop heading={<PageTitle testId="settings-title" className="look-top__title">{t('settings.title')}</PageTitle>} onBack={phone ? () => navigate('/') : undefined} backTestId="settings-back" />
      <main className="look-page">
        <div className="look-settings">
          <h2 id="set-colour">{t('look.settings.colour')}</h2>
          <div><ColourChoice value={a.palette} onChoose={(palette) => chooseAppearance('palette', { palette })} labelledBy="set-colour" />{failed('palette')}</div>
          <h2 id="set-mode">{t('look.settings.mode')}</h2>
          <div><Choices name="mode" value={a.mode} options={[['system', t('appearance.mode.system')], ['light', t('appearance.mode.light')], ['dark', t('appearance.mode.dark')]]} onChoose={(mode) => chooseAppearance('mode', { mode })} labelledBy="set-mode" />{failed('mode')}</div>
          <h2 id="set-look">{t('appearance.look.heading')}</h2>
          <div><Choices name="look" value={uiMode} options={[['standard', t('calm.look.standard.name')], ['calm', t('calm.look.calm.name')]]} onChoose={onLook} labelledBy="set-look" /></div>
          <h2>{t('sidebar.account')}</h2>
          <ul className="look-lines">
            {account?.name ? <li className="look-line-row look-line-row--plain"><span data-testid="settings-name">{account.name}</span>{account.email ? <span className="look-line-row__end" data-testid="settings-email">{account.email}</span> : null}</li> : null}
            {phone ? row('/activity', 'settings-activity', t('nav.activity')) : null}
            {row('/settings/privacy', 'settings-your-privacy', t('settings.yourPrivacy'))}
            {row('/settings/privacy/download', 'settings-download', t('privacy.exportMine'))}
            {row('/settings/about', 'settings-about', t('settings.about'))}
            {account ? <li><button type="button" className="look-line-row" data-testid="signout-button" onClick={account.onSignOut}><span>{t('home.signOut')}</span></button></li> : null}
            {row('/settings/privacy/delete', 'settings-delete', t('privacy.delete'), true)}
          </ul>
        </div>
      </main>
    </>
  );
}
