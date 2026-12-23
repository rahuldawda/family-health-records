import { navigate } from '../router.ts';
import { useEffect } from 'react';
import { SummaryRegion } from '../summary/SummaryRegion.tsx';
import { useSummary, type SummaryContextValue } from '../summary/SummaryProvider.tsx';
import { setWaitingPanel, useCardShowsCount } from '../review/card-shown.ts';
import { openTrendFromHome } from '../summary/trend-entry.ts';
import { useSteady } from './steady.ts';

/** While a press lasts, the first drawing of the summary and new results of the same person wait. Another person, a sign-out, or values that are taken away (a refused read, lost access) never does. */
const mayWait = (drawn: SummaryContextValue | null, next: SummaryContextValue | null): boolean =>
  drawn !== null && next !== null && (drawn.personId === null || (drawn.personId === next.personId && (drawn.view.kind === 'loading' || (drawn.view.kind === 'content' ? next.view.kind === 'content' : next.view.kind !== 'error'))));

/** S5-B8 (STORY-028): the Home slot for the values summary, "Out of range" then "Latest results". With no provider mounted, or no person yet, it draws nothing (the S5-0b seam). `look` is Calm Home's. */
export function SummarySlot({ look = 'standard' }: { look?: 'standard' | 'calm' } = {}) {
  return <SummaryHost look={look} />;
}

function SummaryHost({ look }: { look: 'standard' | 'calm' }) {
  const s = useSteady(useSummary(), mayWait);
  // Calm keeps the provider across its tabs: each time Home comes back the values are read again (a no-op before the first read)
  const refresh = s?.refresh;
  useEffect(() => { refresh?.(); }, [refresh]);
  const cardShowsCount = useCardShowsCount(s?.personId ?? null);
  const panelFor = s?.view.kind === 'waiting' ? s.personId : null;
  useEffect(() => { setWaitingPanel(panelFor); return () => setWaitingPanel(null); }, [panelFor]);
  if (!s || s.personId === null) return null;
  const { personId } = s;
  return (
    <SummaryRegion
      key={personId} view={s.view} look={look} onRetry={s.retry} online={s.online} waiting={s.waiting} cardShowsCount={cardShowsCount}
      onOpenCard={(code) => { openTrendFromHome(code); navigate('/trends'); }} hrefOf={() => '/trends'}
    />
  );
}
