import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { dayMonthYear, type PointInfo } from '@fhr/core';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';

/** The text alternative of a chart ("Show as list"): a real table of the same points, with the same sentence on every row. */
export const TrendTable = forwardRef<HTMLTableElement, { n: number; test: string; points: PointInfo[]; sentences: Map<string, string>; calm: boolean; online: boolean; onSee?: (p: PointInfo) => void }>(function TrendTable(p, ref) {
  const { t } = useTranslation();
  return (
    <div className="trend-table-wrap">
      <table ref={ref} tabIndex={-1} className="trend-table" data-testid={`trend-table-${p.n}`}>
        <caption>{t('trends.table.caption', { test: p.test })}</caption>
        <thead>
          <tr><th scope="col">{t('trends.table.date')}</th><th scope="col">{t('trends.table.value')}</th><th scope="col">{t('trends.table.unit')}</th><th scope="col">{t('trends.table.status')}</th><th scope="col">{t('trends.table.range')}</th><th scope="col">{t('trends.table.source')}</th></tr>
        </thead>
        <tbody>
          {p.points.map((pt) => (
            <tr key={pt.id} data-testid={`trend-row-${pt.id}`} aria-label={p.sentences.get(pt.id)}>
              <td>{dayMonthYear(pt.date)}</td>
              <td>{pt.valueText}</td>
              <td>{pt.unit}</td>
              <td>
                <RangeStatus state={pt.status} size={p.calm ? 'calm' : 'standard'} testId={`trend-row-status-${pt.id}`} />
                {!pt.verified ? <StatusChip kind="unverified" size={p.calm ? 'calm' : 'standard'} testId={`trend-row-status-${pt.id}`} /> : null}
              </td>
              <td>{pt.rangeText ?? ''}</td>
              <td>
                {pt.sourceDeleted
                  ? <StatusChip kind="sourceDeleted" size={p.calm ? 'calm' : 'standard'} testId={`trend-row-source-${pt.id}`} />
                  : <button type="button" className="btn btn-text trend-see" data-testid={`trend-row-see-${pt.id}`} aria-disabled={p.online ? undefined : 'true'} onClick={() => { if (p.online) p.onSee?.(pt); }}>{p.online ? t('trends.table.see') : t('trends.offline')}</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
