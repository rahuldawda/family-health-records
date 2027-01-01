import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, type RouteName } from './router.ts';
import { Sidebar, type SidebarAccount } from './Sidebar.tsx';
import { useWide } from './sidebar-state.ts';

// Material Symbols drawn inline (NAVIGATION section 4: home, description, show_chart, more_horiz); the word beside each is the label.
const ICON = {
  home: 'M12 3 2 12h3v8h5v-5h4v5h5v-8h3z',
  reports: 'M6 2h9l5 5v15H6zm8 1.5V8h4.5zM8 12v2h8v-2zm0 4v2h8v-2z',
  trends: 'M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z',
  more: 'M6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
};
const tabFace = (icon: keyof typeof ICON, label: string) => (
  <>
    <span className="appnav-icon"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d={ICON[icon]} fill="currentColor" /></svg></span>
    <span data-word={label}>{label}</span>
  </>
);

/** The app frame: Home, Reports, Trends and More (the order of docs/design/NAVIGATION.md), as a bottom bar or, from 48rem, a left sidebar with the account at its end (STORY-121).
    `sideOnly`: a page that has no bar on a phone (Settings and the pages under it); there the frame takes no box, so the page is as it would be alone. */
export function AppNav({ route, online = true, account, sideOnly = false, off, children }: { route: RouteName; online?: boolean; account?: SidebarAccount | null; sideOnly?: boolean; off?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const wide = useWide();
  const framed = wide || !sideOnly;
  const reportsActive = route === 'reports' || route === 'report' || route === 'reportPage';
  const moreActive = route !== 'home' && route !== 'trends' && route !== 'emergency' && route !== 'emergencyPerson' && !reportsActive;
  return (
    <div className={framed ? 'has-nav' : 'no-box'}>
      <div className={framed ? 'nav-content' : 'no-box'}>
        {online || sideOnly ? null : <p className="banner banner-error" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p>}
        {children}
      </div>
      {framed ? <Sidebar account={account ?? null} off={off ?? false}><nav className="appnav" aria-label={t('nav.more')}>
        <button type="button" className="appnav-item" data-testid="nav-home" aria-current={moreActive || reportsActive || route === 'trends' || route === 'emergency' || route === 'emergencyPerson' ? undefined : 'page'} onClick={() => navigate('/')}>{tabFace('home', t('nav.home'))}</button>
        <button type="button" className="appnav-item" data-testid="nav-reports" aria-current={reportsActive ? 'page' : undefined} onClick={() => navigate('/reports')}>{tabFace('reports', t('reports.title'))}</button>
        <button type="button" className="appnav-item" data-testid="nav-trends" aria-current={route === 'trends' ? 'page' : undefined} onClick={() => navigate('/trends')}>{tabFace('trends', t('trends.title'))}</button>
        <button type="button" className="appnav-item" data-testid="nav-more" aria-current={moreActive ? 'page' : undefined} onClick={() => navigate('/more')}>{tabFace('more', t('nav.more'))}</button>
      </nav></Sidebar> : null}
    </div>
  );
}
