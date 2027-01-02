import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FamilyApi, PersonChoiceController, RoleWord } from '@fhr/core';
import { ReportsContent } from './reports/ReportsTab.tsx';
import type { CalmTabName } from './CalmShell.tsx';
import { DisclaimerFooter } from './DisclaimerFooter.tsx';
import { PageTitle } from './Heading.tsx';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { HomeResults } from './home/HomeResults.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { LoadFailed } from './look/Notice.tsx';
import { useSummary } from './summary/SummaryProvider.tsx';

/** One Calm tab's content until slice 5 fills it: its title and the design's empty, loading or load-failure state. Calm type and 64 px buttons come from the page's look. */
export function CalmTab(p: { /** The Reports tab's list (S5-B9); set with the signed-in services. Without it Reports keeps its empty state. */ reports?: { api: FamilyApi; token: () => Promise<string | null>; online: boolean; choice: PersonChoiceController }; tab: CalmTabName; /** The Values to check card (S5-A11), Home only; it is handed the way to say its count has answered. */ review?: (onCounts: (personId: string) => void) => ReactNode; choice?: PersonChoiceController; /** False until "who may add" has answered. */ addAnswered?: boolean; /** False unless the counts say the Home person has no value at all: "No results yet" is shown only then (NAVIGATION 11.4). Default true. */ homeEmpty?: boolean; status: 'empty' | 'loading' | 'error' | 'offline'; /** Set when the people or the stored choice could not load (S5-B4): shown in place of the content, with its own retry. */ personState?: ReactNode; /** The "not saved" line and the "person gone" message (S5-B4), at the top of the content. */ notices?: ReactNode; role: RoleWord; onRetry?: () => void; onOpenEmergency?: () => void; /** The way into "Add a report" (S5-A6); drawn on Home and Reports for a person who may add one, last before the footer spacer. */ addReport?: ReactNode }) {
  const { t } = useTranslation();
  // S5-B8: with the summary mounted, Calm Home's results are its two sections and states, not the interim "no results" line.
  const summaryHere = useSummary() !== null && p.tab === 'home';
  const title = { home: t('calm.tab.home'), reports: t('calm.tab.reports'), trends: t('calm.tab.trends') }[p.tab];
  const home = p.tab === 'home';
  const states = (
    <>
      {p.notices}
      {p.personState}
      {!home && p.status === 'loading' ? <p role="status">{t('common.loading')}</p> : null}
      {p.status === 'error' ? (
        <div role="alert">
          <p>{t('common.loadFailed')}</p>
          <button type="button" className="btn btn-primary" data-testid="calm-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button>
        </div>
      ) : null}
      {/* Offline with nothing loaded (the web keeps no copy): that it needs a connection. Whether anything is saved is not known, so nothing is said about it. No Try again while there is no connection (S5-B8, STORY-072), as in the Android app: it comes with the connection, when the state is `error`. */}
      {p.status === 'offline' ? <LoadFailed offline words={t('family.needsConnection')} testId="calm-offline" /> : null}
    </>
  );
  const nothing = p.status === 'empty' && !p.personState && !summaryHere && !(p.tab === 'reports' && p.reports) ? (
    <>
      {home && p.homeEmpty === false ? null : <p>{p.tab === 'reports' ? t('calm.tab.noReports') : t('calm.tab.noResults')}</p>}
      {p.tab === 'reports' && p.role === 'viewer' ? <p className="note">{t('calm.tab.askFamily')}</p> : null}
    </>
  ) : null;
  return (
    <section className="calm-content">
      {/* Keyed by the tab: a tab change remounts the h1, so the tab title is set and focus moves to it (W-2) while the family data stays loaded. */}
      <PageTitle key={p.tab} testId={home ? 'home-title' : p.tab === 'reports' ? 'reports-title' : undefined}>{title}</PageTitle>
      {/* Home (STORY-120): the emergency card waits for nothing, and everything that is said or read later stands below it. */}
      {home ? <EmergencySlot look="calm" onOpen={p.onOpenEmergency} /> : null}
      {states}
      {home ? (
        <HomeResults choice={p.choice} hasCard={!!(p.review && p.choice)} addAnswered={p.addAnswered} otherAnswered={p.status !== 'loading'}>
          {(onCounts) => (
            <>
              {/* OD-046: while a value waits, "Values to check" stands above the results */}
              {p.review?.(onCounts)}
              <SummarySlot look="calm" />
              {nothing}
              {p.addReport}
            </>
          )}
        </HomeResults>
      ) : null}
      {p.tab === 'reports' && p.reports && p.status === 'empty' && !p.personState ? <ReportsContent {...p.reports} look="calm" role={p.role} addReport={p.addReport} /> : null}
      {home ? null : nothing}
      {p.tab === 'reports' && !p.reports ? p.addReport : null}
      {/* A short page: the spacer takes the free height, so the footer sits at the bottom of the window (NAVIGATION 11.3, rule 4). A long page: it has no height left to take, so the footer follows the content. */}
      {home ? <><div className="calm-grow" aria-hidden="true" /><DisclaimerFooter mode="calm" /></> : null}
    </section>
  );
}
