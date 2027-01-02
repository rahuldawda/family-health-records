import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';
import { Icon, type IconName } from './look/Icon.tsx';
import { navigate, type RouteName } from './router.ts';
import { Sidebar, type SidebarAccount } from './Sidebar.tsx';
import { useLaptop } from './sidebar-state.ts';
import { askToAdd } from './upload/ask.ts';

// Lucide lines; the word beside each is the label.
const ICON = { home: 'house', reports: 'file-text', trends: 'trending-up', family: 'users', activity: 'history', add: 'plus' } as const satisfies Record<string, IconName>;
const tabFace = (icon: keyof typeof ICON, label: string) => (
  <>
    <span className="appnav-icon"><Icon name={ICON[icon]} /></span>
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
export function AppNav({ route, online = true, account, sideOnly = false, off, canAdd = true, children }: { /** False once it is known that this person may add no report: the bar of a phone then has no "Add". */ canAdd?: boolean; route: RouteName; online?: boolean; account?: SidebarAccount | null; sideOnly?: boolean; off?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const wide = useLaptop();
  const framed = wide || !sideOnly;
  const place = placeOf(route);
  const item = (icon: keyof typeof ICON, to: string, label: string, current: boolean) => (
    <button type="button" className="appnav-item" data-testid={`nav-${icon}`} aria-current={current ? 'page' : undefined} onClick={() => navigate(to)}>{tabFace(icon, label)}</button>
  );
  return (
    <div className={framed ? 'has-nav' : 'no-box'}>
      <div className={framed ? 'nav-content' : 'no-box'} data-offline={online || sideOnly ? undefined : ''}>
        {online || sideOnly ? null : <Notice kind="offline" live="status" testId="offline-banner">{t('common.offlineBanner')}</Notice>}
        {children}
      </div>
      {framed ? <Sidebar account={account ?? null} off={off ?? false} wide={wide}><nav className="appnav" aria-label={t('calm.tab.nav')}>
        {item('home', '/', t('nav.home'), place === 'home')}
        {item('reports', '/reports', t('reports.title'), place === 'reports')}
        {wide || !canAdd ? null : <button type="button" className="appnav-item" data-testid="add-report" aria-description={t('upload.open')} onClick={askToAdd}>{tabFace('add', t('look.phone.add'))}</button>}
        {item('trends', '/trends', t('trends.title'), place === 'trends')}
        {item('family', '/family', t('nav.family'), place === 'family')}
        {wide ? item('activity', '/activity', t('nav.activity'), place === 'activity') : null}
      </nav></Sidebar> : null}
    </div>
  );
}
