import { useTranslation } from 'react-i18next';
import { homeGroups } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { useSummary } from '../summary/SummaryProvider.tsx';

/** "Latest report, 12 Dec 2026" beside the person's name (components.md section 5 rule 1): which report Home speaks of. Nothing until there is a result. */
export function LatestReport() {
  const { t } = useTranslation();
  const s = useSummary();
  const latest = s && s.personId !== null && s.view.kind === 'content' ? homeGroups(s.view.summary).latest : null;
  return latest === null ? null : <span className="look-date" data-testid="home-latest">{t('look.latest', { date: formatDate(latest) })}</span>;
}
