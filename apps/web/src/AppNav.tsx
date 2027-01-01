import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, type RouteName } from './router.ts';
import { Sidebar, type SidebarAccount } from './Sidebar.tsx';
import { useLaptop } from './sidebar-state.ts';

// Material Symbols drawn inline (NAVIGATION section 4: home, description, show_chart, group, history, more_horiz); the word beside each is the label.
const ICON = {
  home: 'M12 3 2 12h3v8h5v-5h4v5h5v-8h3z',
  reports: 'M6 2h9l5 5v15H6zm8 1.5V8h4.5zM8 12v2h8v-2zm0 4v2h8v-2z',
  trends: 'M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z',
  family: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7.5 0a3.5 3.5 0 1 0-1.6-6.6 6 6 0 0 1 0 6.2 3.5 3.5 0 0 0 1.6.4zM9 13c-3 0-8 1.5-8 4.5V20h16v-2.5c0-3-5-4.5-8-4.5zm8.1.1c1.2 1 1.9 2.4 1.9 4.4V20h4v-2.5c0-2.6-3.5-4-5.9-4.4z',
  activity: 'M13 3a9 9 0 0 0-9 9H1l4 4 4-4H6a7 7 0 1 1 2.05 4.95l-1.42 1.42A9 9 0 1 0 13 3zm-1 5v5l4.25 2.52.77-1.28-3.52-2.09V8z',
  more: 'M6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
};
const tabFace = (icon: keyof typeof ICON, label: string) => (
  <>
    <span className="appnav-icon"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d={ICON[icon]} fill="currentColor" /></svg></span>
    <span data-word={label}>{label}</span>
  </>
);

const FAMILY: readonly RouteName[] = ['family', 'familyAdd', 'familyRoles', 'familyTransfer', 'familyInvite', 'familyInvites', 'familyRequests', 'familyPerson', 'familyLeave'];
type Place = 'home' | 'reports' | 'trends' | 'family' | 'activity' | 'other' | 'none';
function placeOf(route: RouteName): Place {
  if (route === 'emergency' || route === 'emergencyPerson') return 'none'; // the card is no page of the navigation (STORY-051)
  if (route === 'home') return 'home';
  if (route === 'reports' || route === 'report' || route === 'reportPage') return 'reports';
  if (route === 'trends' || route === 'activity') return route;
  return FAMILY.includes(route) ? 'family' : 'other';
}

/** The app frame (the order of docs/design/NAVIGATION.md): Home, Reports, Trends and More as a bottom bar or, from 48rem, a left sidebar with the account at its end (STORY-121). The sidebar has room, so it
    lists Family and Activity themselves and has no More; Settings is in the account (STORY-128). `sideOnly`: a page that has no bar on a phone (Settings and the pages under it); there the frame takes no box, so the page is as it would be alone. */
export function AppNav({ route, online = true, account, sideOnly = false, off, children }: { route: RouteName; online?: boolean; account?: SidebarAccount | null; sideOnly?: boolean; off?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const wide = useLaptop();
  const framed = wide || !sideOnly;
  const place = placeOf(route);
  const item = (icon: keyof typeof ICON, to: string, label: string, current: boolean) => (
    <button type="button" className="appnav-item" data-testid={`nav-${icon}`} aria-current={current ? 'page' : undefined} onClick={() => navigate(to)}>{tabFace(icon, label)}</button>
  );
  return (
    <div className={framed ? 'has-nav' : 'no-box'}>
      <div className={framed ? 'nav-content' : 'no-box'}>
        {online || sideOnly ? null : <p className="banner banner-error" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p>}
        {children}
      </div>
      {framed ? <Sidebar account={account ?? null} off={off ?? false} wide={wide}><nav className="appnav" aria-label={wide ? t('calm.tab.nav') : t('nav.more')}>
        {item('home', '/', t('nav.home'), place === 'home')}
        {item('reports', '/reports', t('reports.title'), place === 'reports')}
        {item('trends', '/trends', t('trends.title'), place === 'trends')}
        {wide ? item('family', '/family', t('nav.family'), place === 'family') : null}
        {wide ? item('activity', '/activity', t('nav.activity'), place === 'activity') : null}
        {wide ? null : item('more', '/more', t('nav.more'), place === 'family' || place === 'activity' || place === 'other')}
      </nav></Sidebar> : null}
    </div>
  );
}
