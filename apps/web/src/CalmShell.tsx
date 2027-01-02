import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, onLinkClick, takeOpened } from './router.ts';
import { scrollToPageTop } from './page-top.ts';
import { Icon } from './look/Icon.tsx';
import { Sidebar, type SidebarAccount } from './Sidebar.tsx';
import { useWide } from './sidebar-state.ts';

export type CalmTabName = 'home' | 'reports' | 'trends';
const PATH: Record<CalmTabName, string> = { home: '/', reports: '/reports', trends: '/trends' };

const ICON = { home: 'house', reports: 'file-text', trends: 'chart-column', settings: 'settings' } as const;
const CalmIcon = ({ of }: { of: keyof typeof ICON }) => <Icon name={ICON[of]} width="32" height="32" />;

function Tabs({ tab: on }: { tab?: CalmTabName | undefined }) {
  const { t } = useTranslation();
  const tabs: Array<[CalmTabName, string]> = [['home', t('calm.tab.home')], ['reports', t('calm.tab.reports')], ['trends', t('calm.tab.trends')]];
  return (
    <nav className="calm-tabs" aria-label={t('calm.tab.nav')}>
      {tabs.map(([tab, label]) => (
        <a key={tab} className="calm-tab-link" href={PATH[tab]} data-testid={`calm-tab-${tab}`} aria-current={on === tab ? 'page' : undefined} onClick={onLinkClick(PATH[tab])}>
          <span className="calm-tab-icon"><CalmIcon of={tab} /></span><span data-word={label} data-testid={tab === 'reports' ? 'nav-reports' : undefined}>{label}</span>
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
          <CalmIcon of="settings" /><span>{t('home.settings')}</span>
        </button>
      </header>
      <Sidebar account={p.account} wide={wide} calm><Tabs tab={p.tab} /></Sidebar>
      {p.online === false ? <p className="banner banner-error calm-offline" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p> : null}
      <main className="calm-main">{p.children}</main>
    </div></div>
  );
}
