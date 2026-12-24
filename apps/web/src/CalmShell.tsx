import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, onLinkClick, takeOpened } from './router.ts';
import { scrollToPageTop } from './page-top.ts';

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

/** The Calm shell (STORY-073): a top bar with Settings (icon and word), then exactly three tabs, Home, Reports and Trends, each with an icon and its word. No More, no drawer, no Show Doctor yet. */
export function CalmShell(p: { tab: CalmTabName; online?: boolean; onSettings?: () => void; /** The person button with its messages (S5-B4); `loadedPeople` says the people and the stored choice have settled, so a test can tell "one person, no button" from "not loaded yet". */ personBar?: ReactNode; loadedPeople?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  // a tab (or the shell itself) that the person has just opened starts at its own top
  useEffect(() => { if (takeOpened()) scrollToPageTop(); }, [p.tab]);
  const tabs: Array<[CalmTabName, string]> = [['home', t('calm.tab.home')], ['reports', t('calm.tab.reports')], ['trends', t('calm.tab.trends')]];
  return (
    <div className="calm">
      <header className="calm-bar" data-loaded-people={p.loadedPeople ? 'true' : undefined}>
        {p.personBar ? <div className="calm-person">{p.personBar}</div> : null}
        <button type="button" className="calm-settings" data-testid="settings-open" onClick={p.onSettings ?? (() => navigate('/settings'))}>
          <Icon d={ICON.settings} /><span>{t('home.settings')}</span>
        </button>
      </header>
      <nav className="calm-tabs" aria-label={t('calm.tab.nav')}>
        {tabs.map(([tab, label]) => (
          <a key={tab} className="calm-tab-link" href={PATH[tab]} data-testid={`calm-tab-${tab}`} aria-current={p.tab === tab ? 'page' : undefined} onClick={onLinkClick(PATH[tab])}>
            <span className="calm-tab-icon"><Icon d={ICON[tab]} /></span><span data-testid={tab === 'reports' ? 'nav-reports' : undefined}>{label}</span>
          </a>
        ))}
      </nav>
      {p.online === false ? <p className="banner banner-error calm-offline" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p> : null}
      <main className="calm-main">{p.children}</main>
    </div>
  );
}
