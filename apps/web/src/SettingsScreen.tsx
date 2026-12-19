import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { navigate, onLinkClick } from './router.ts';

export function SettingsScreen() {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageTitle>{t('settings.title')}</PageTitle>
      <ul className="rows">
        <li><a className="row" href="/settings/privacy" data-testid="settings-your-privacy" onClick={onLinkClick('/settings/privacy')}>{t('settings.yourPrivacy')}</a></li>
      </ul>
      <button type="button" className="btn btn-text" onClick={() => navigate('/')}>{t('common.back')}</button>
    </main>
  );
}
