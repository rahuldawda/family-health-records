import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { PageTitle } from './Heading.tsx';
import { navigate, onLinkClick } from './router.ts';

export function SettingsScreen({ uiMode = 'standard', onSignOut }: { uiMode?: UiMode; onSignOut?: () => void } = {}) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageTitle>{t('settings.title')}</PageTitle>
      <ul className="rows">
        <li>
          <a className="row" href="/settings/look" data-testid="settings-look" onClick={onLinkClick('/settings/look')}>
            <span className="row-text"><span>{t('calm.look.row')}</span><span className="note" data-testid="settings-look-current">{uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard')}</span></span>
          </a>
        </li>
        <li><a className="row" href="/settings/privacy" data-testid="settings-your-privacy" onClick={onLinkClick('/settings/privacy')}>{t('settings.yourPrivacy')}</a></li>
        {onSignOut ? <li><button type="button" className="row row-button" data-testid="signout-button" onClick={onSignOut}>{t('home.signOut')}</button></li> : null}
      </ul>
      <button type="button" className="btn btn-text" onClick={() => navigate('/')}>{t('common.back')}</button>
    </main>
  );
}
