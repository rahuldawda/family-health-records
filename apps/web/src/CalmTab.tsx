import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { RoleWord } from '@fhr/core';
import type { CalmTabName } from './CalmShell.tsx';
import { DisclaimerFooter } from './DisclaimerFooter.tsx';
import { PageTitle } from './Heading.tsx';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { useSummary } from './summary/SummaryProvider.tsx';

/** One Calm tab's content until slice 5 fills it: its title and the design's empty, loading or load-failure state. Calm type and 64 px buttons come from the page's look. */
export function CalmTab(p: { tab: CalmTabName; status: 'empty' | 'loading' | 'error' | 'offline'; /** Set when the people or the stored choice could not load (S5-B4): shown in place of the content, with its own retry. */ personState?: ReactNode; /** The "not saved" line and the "person gone" message (S5-B4), at the top of the content. */ notices?: ReactNode; role: RoleWord; onRetry?: () => void; onOpenEmergency?: () => void; /** The way into "Add a report" (S5-A6); drawn on Home and Reports for a person who may add one, after the emergency card on Home, before the footer spacer. */ addReport?: ReactNode }) {
  const { t } = useTranslation();
  // S5-B8: with the summary mounted, Calm Home's results are its two sections and states, not the interim "no results" line.
  const summaryHere = useSummary() !== null && p.tab === 'home';
  const title = { home: t('calm.tab.home'), reports: t('calm.tab.reports'), trends: t('calm.tab.trends') }[p.tab];
  return (
    <section className="calm-content">
      {p.notices}
      {/* Keyed by the tab: a tab change remounts the h1, so the tab title is set and focus moves to it (W-2) while the family data stays loaded. */}
      <PageTitle key={p.tab} testId={p.tab === 'home' ? 'home-title' : undefined}>{title}</PageTitle>
      {p.personState}
      {p.status === 'loading' ? <p role="status">{t('common.loading')}</p> : null}
      {p.status === 'error' ? (
        <div role="alert">
          <p>{t('common.loadFailed')}</p>
          <button type="button" className="btn btn-primary" data-testid="calm-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button>
        </div>
      ) : null}
      {/* Offline with nothing loaded (the web keeps no copy): the banner says so; no error and no Try again. */}
      {p.status === 'offline' ? <p>{t('calm.tab.nothingSaved')}</p> : null}
      {p.tab === 'home' ? <SummarySlot look="calm" /> : null}
      {p.status === 'empty' && !p.personState && !summaryHere ? (
        <>
          <p>{p.tab === 'reports' ? t('calm.tab.noReports') : t('calm.tab.noResults')}</p>
          {p.tab === 'reports' && p.role === 'viewer' ? <p className="note">{t('calm.tab.askFamily')}</p> : null}
        </>
      ) : null}
      {p.tab === 'home' ? <EmergencySlot look="calm" onOpen={p.onOpenEmergency} /> : null}
      {p.tab !== 'trends' ? p.addReport : null}
      {/* A short page: the spacer takes the free height, so the footer sits at the bottom of the window (NAVIGATION 11.3, rule 4). A long page: it has no height left to take, so the footer follows the content. */}
      {p.tab === 'home' ? <><div className="calm-grow" aria-hidden="true" /><DisclaimerFooter mode="calm" /></> : null}
    </section>
  );
}
