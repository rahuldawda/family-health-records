import { navigate } from '../router.ts';
import { useEffect } from 'react';
import { SummaryRegion } from '../summary/SummaryRegion.tsx';
import { summaryMayWait } from '@fhr/core';
import { useSummary } from '../summary/SummaryProvider.tsx';
import { setResultsFailed, setWaitingPanel, useCardShowsCount } from '../review/card-shown.ts';
import { openTrendFromHome } from '../summary/trend-entry.ts';
import { useSteady } from './steady.ts';

/** S5-B8 (STORY-028): the Home slot for the values summary, "Out of range" then "Latest results". With no provider mounted, or no person yet, it draws nothing (the S5-0b seam). `look` is Calm Home's. */
export function SummarySlot({ look = 'standard', laptop = false, phone = false }: { /** Standard on a phone: rows, not cards (STORY-133). */ phone?: boolean; look?: 'standard' | 'calm'; /** Standard on a laptop: lists, not cards (STORY-133). */ laptop?: boolean } = {}) {
  return <SummaryHost look={look} laptop={laptop} phone={phone} />;
}

function SummaryHost({ look, laptop, phone }: { look: 'standard' | 'calm'; laptop: boolean; phone: boolean }) {
  const s = useSteady(useSummary(), summaryMayWait);
  // Calm keeps the provider across its tabs: each time Home comes back the values are read again (a no-op before the first read)
  const refresh = s?.refresh;
  useEffect(() => { refresh?.(); }, [refresh]);
  const cardShowsCount = useCardShowsCount(s?.personId ?? null);
  const panelFor = s?.view.kind === 'waiting' ? s.personId : null;
  useEffect(() => { setWaitingPanel(panelFor); return () => setWaitingPanel(null); }, [panelFor]);
  const failedFor = look === 'standard' && s?.view.kind === 'error' ? s.personId : null;
  useEffect(() => { setResultsFailed(failedFor); return () => setResultsFailed(null); }, [failedFor]);
  if (!s || s.personId === null) return null;
  const { personId } = s;
  return (
    <SummaryRegion
      key={personId} view={s.view} look={look} laptop={laptop} phone={phone} onRetry={s.retry} online={s.online} page={s.page} waiting={s.waiting} cardShowsCount={cardShowsCount}
      onOpenCard={(code) => { openTrendFromHome(code); navigate('/trends'); }} hrefOf={() => '/trends'} onOpenReports={() => navigate('/reports')}
    />
  );
}
