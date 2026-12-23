import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, type RouteName } from './router.ts';

/** The app frame: Home, Reports, Trends and More (the order of docs/design/NAVIGATION.md), as a bottom bar or a left rail. */
export function AppNav({ route, online = true, children }: { route: RouteName; online?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const reportsActive = route === 'reports' || route === 'report' || route === 'reportPage';
  const moreActive = route !== 'home' && route !== 'trends' && route !== 'emergency' && route !== 'emergencyPerson' && !reportsActive;
  return (
    <div className="has-nav">
      {online ? null : <p className="banner banner-error" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p>}
      {children}
      <nav className="appnav" aria-label={t('nav.more')}>
        <button type="button" className="appnav-item" data-testid="nav-home" aria-current={moreActive || reportsActive || route === 'trends' || route === 'emergency' || route === 'emergencyPerson' ? undefined : 'page'} onClick={() => navigate('/')}>{t('nav.home')}</button>
        <button type="button" className="appnav-item" data-testid="nav-reports" aria-current={reportsActive ? 'page' : undefined} onClick={() => navigate('/reports')}>{t('reports.title')}</button>
        <button type="button" className="appnav-item" data-testid="nav-trends" aria-current={route === 'trends' ? 'page' : undefined} onClick={() => navigate('/trends')}>{t('trends.title')}</button>
        <button type="button" className="appnav-item" data-testid="nav-more" aria-current={moreActive ? 'page' : undefined} onClick={() => navigate('/more')}>{t('nav.more')}</button>
      </nav>
    </div>
  );
}
