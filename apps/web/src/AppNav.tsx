import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, type RouteName } from './router.ts';

/** The app frame: Home, Trends and More (Reports arrives in a later slice), as a bottom bar or a left rail. */
export function AppNav({ route, online = true, children }: { route: RouteName; online?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const moreActive = route !== 'home' && route !== 'trends' && route !== 'emergency' && route !== 'emergencyPerson';
  return (
    <div className="has-nav">
      {online ? null : <p className="banner banner-error" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p>}
      {children}
      <nav className="appnav" aria-label={t('nav.more')}>
        <button type="button" className="appnav-item" data-testid="nav-home" aria-current={moreActive || route === 'trends' || route === 'emergency' || route === 'emergencyPerson' ? undefined : 'page'} onClick={() => navigate('/')}>{t('nav.home')}</button>
        <button type="button" className="appnav-item" data-testid="nav-trends" aria-current={route === 'trends' ? 'page' : undefined} onClick={() => navigate('/trends')}>{t('trends.title')}</button>
        <button type="button" className="appnav-item" data-testid="nav-more" aria-current={moreActive ? 'page' : undefined} onClick={() => navigate('/more')}>{t('nav.more')}</button>
      </nav>
    </div>
  );
}
