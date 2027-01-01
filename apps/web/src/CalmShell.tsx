import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, onLinkClick, takeOpened } from './router.ts';
import { scrollToPageTop } from './page-top.ts';
import { Sidebar, type SidebarAccount } from './Sidebar.tsx';
import { useWide } from './sidebar-state.ts';

export type CalmTabName = 'home' | 'reports' | 'trends';
const PATH: Record<CalmTabName, string> = { home: '/', reports: '/reports', trends: '/trends' };

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true" focusable="false"><path d={d} fill="currentColor" /></svg>
);
const ICON: Record<CalmTabName | 'settings', string> = {
  home: 'M12 3 2 12h3v8h5v-5h4v5h5v-8h3z',
  reports: 'M6 2h9l5 5v15H6zm8 1.5V8h4.5zM8 12v2h8v-2zm0 4v2h8v-2z',
  trends: 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 5v-2l-2.1-.5-.6-1.4 1.2-1.8-1.4-1.4-1.8 1.2-1.4-.6L14 4h-2l-.5 2.1-1.4.6-1.8-1.2-1.4 1.4 1.2 1.8-.6 1.4L5 11v2l2.1.5.6 1.4-1.2 1.8 1.4 1.4 1.8-1.2 1.4.6L12 20h2l.5-2.1 1.4-.6 1.8 1.2 1.4-1.4-1.2-1.8.6-1.4z',
};

function Tabs({ tab: on }: { tab?: CalmTabName | undefined }) {
  const { t } = useTranslation();
  const tabs: Array<[CalmTabName, string]> = [['home', t('calm.tab.home')], ['reports', t('calm.tab.reports')], ['trends', t('calm.tab.trends')]];
  return (
    <nav className="calm-tabs" aria-label={t('calm.tab.nav')}>
      {tabs.map(([tab, label]) => (
        <a key={tab} className="calm-tab-link" href={PATH[tab]} data-testid={`calm-tab-${tab}`} aria-current={on === tab ? 'page' : undefined} onClick={onLinkClick(PATH[tab])}>
          <span className="calm-tab-icon"><Icon d={ICON[tab]} /></span><span data-word={label} data-testid={tab === 'reports' ? 'nav-reports' : undefined}>{label}</span>
        </a>
      ))}
    </nav>
  );
}

/** The sidebar beside a Calm page that has no tabs on a phone (a report, the emergency card, Settings and the pages under it; STORY-121). Below 48rem there is no sidebar and the
    frame takes no box, so the page is as it would be alone. */
export function CalmSide({ tab, account, off, alone = 'no-box', children }: { tab?: CalmTabName | undefined; account?: SidebarAccount | null; off?: boolean; /** The class of the page's own outer box where there is no sidebar. */ alone?: string | undefined; children: ReactNode }) {
  const wide = useWide();
  return (
    <div className={wide ? 'calm calm-side' : alone}>
      <div className={wide ? 'calm-frame' : 'no-box'}>
        <div className={wide ? 'calm-page' : 'no-box'}>{children}</div>
        {wide ? <Sidebar account={account ?? null} off={off ?? false} wide calm><Tabs tab={tab} /></Sidebar> : null}
      </div>
    </div>
  );
}

/** The Calm shell (STORY-073): a top bar with Settings (icon and word), then exactly three tabs, Home, Reports and Trends, each with an icon and its word. No More, no drawer, no Show Doctor yet. */
export function CalmShell(p: { tab: CalmTabName; online?: boolean; onSettings?: () => void; /** The person button with its messages (S5-B4); `loadedPeople` says the people and the stored choice have settled, so a test can tell "one person, no button" from "not loaded yet". */ personBar?: ReactNode; loadedPeople?: boolean; account?: SidebarAccount | null; children: ReactNode }) {
  const { t } = useTranslation();
  const wide = useWide();
  // a tab (or the shell itself) that the person has just opened starts at its own top
  useEffect(() => { if (takeOpened()) scrollToPageTop(); }, [p.tab]);
  return (
    <div className="calm"><div className="calm-frame">
      <header className="calm-bar" data-loaded-people={p.loadedPeople ? 'true' : undefined}>
        {p.personBar ? <div className="calm-person">{p.personBar}</div> : null}
        <button type="button" className="calm-settings" data-testid="settings-open" onClick={p.onSettings ?? (() => navigate('/settings'))}>
          <Icon d={ICON.settings} /><span>{t('home.settings')}</span>
        </button>
      </header>
      <Sidebar account={p.account} wide={wide} calm><Tabs tab={p.tab} /></Sidebar>
      {p.online === false ? <p className="banner banner-error calm-offline" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p> : null}
      <main className="calm-main">{p.children}</main>
    </div></div>
  );
}
