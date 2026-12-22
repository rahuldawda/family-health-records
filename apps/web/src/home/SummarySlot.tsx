import { navigate } from '../router.ts';
import { SummaryRegion } from '../summary/SummaryRegion.tsx';
import { useSummary } from '../summary/SummaryProvider.tsx';

/** S5-B8 (STORY-028): the Home slot for the values summary, "Out of range" then "Latest results". With no provider mounted, or no person yet, it draws nothing (the S5-0b seam). `look` is Calm Home's. */
export function SummarySlot({ look = 'standard' }: { look?: 'standard' | 'calm' } = {}) {
  return <SummaryHost look={look} />;
}

function SummaryHost({ look }: { look: 'standard' | 'calm' }) {
  const s = useSummary();
  if (!s || s.personId === null) return null;
  const { personId, trendHref } = s;
  return (
    <SummaryRegion
      key={personId} view={s.view} look={look} onRetry={s.retry} waiting={s.waiting}
      onOpenCard={trendHref ? (code) => navigate(trendHref(personId, code)) : undefined} hrefOf={trendHref ? (code) => trendHref(personId, code) : undefined}
    />
  );
}
