import { useTranslation } from 'react-i18next';
import { hasRangeLine, type RangeLineRow } from '@fhr/core';

/** What the bar is, once per page that has one (docs/clinical/range-bar.md, point 2). `rows` are the rows the page can draw. */
export function RangeLineNote({ rows, className, testId }: { rows: readonly (RangeLineRow | null)[]; className?: string; testId: string }) {
  const { t } = useTranslation();
  return rows.some(hasRangeLine) ? <p className={className ? `range-line-note ${className}` : 'range-line-note'} data-testid={testId}>{t('status.barNote')}</p> : null;
}
