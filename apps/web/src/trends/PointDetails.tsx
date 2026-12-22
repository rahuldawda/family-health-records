import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { dayMonthYear, type PointInfo } from '@fhr/core';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';

export interface PointDetailsProps {
  points: PointInfo[]; calm: boolean; online: boolean;
  /** At 1280 in Standard the details are a panel under the legend, not a dialog (the chart stays visible). */
  panel: boolean;
  onClose: () => void;
  /** Opens the report page (S5-B10 supplies it); the id of a value is all it needs. */
  onSee?: (p: PointInfo) => void;
}

function Card({ p, calm, online, onSee }: { p: PointInfo; calm: boolean; online: boolean; onSee?: (p: PointInfo) => void }) {
  const { t } = useTranslation();
  const size = calm ? 'calm' : 'standard';
  return (
    <section className="trend-card" data-testid={`trend-detail-${p.id}`} aria-label={p.seriesName}>
      <p className="trend-card-name"><strong>{p.seriesName}</strong></p>
      <p className="note" data-testid={`trend-detail-date-${p.id}`}>{dayMonthYear(p.date)}</p>
      <p className="trend-value" data-testid={`trend-detail-value-${p.id}`}>{p.valueText} {p.unit}</p>
      <p><RangeStatus state={p.status} size={size} testId={`trend-detail-status-${p.id}`} /></p>
      {p.rangeText ? <p data-testid={`trend-detail-range-${p.id}`}>{t('trends.details.range', { range: `${p.rangeText} ${p.unit}` })}</p> : null}
      {p.reported ? (
        <p data-testid={`trend-detail-reported-${p.id}`}>
          {t('trends.details.reported', { value: p.reported.text, unit: p.reported.unit })}
          {p.printedRange ? <><br />{t('trends.details.printed', { range: p.printedRange.text, unit: p.printedRange.unit })}</> : null}
        </p>
      ) : null}
      {!p.verified || p.sourceDeleted ? (
        <p className="trend-chips">
          {!p.verified ? <span data-testid={`trend-detail-unverified-${p.id}`}><StatusChip kind="unverified" size={size} testId={`trend-detail-status-${p.id}`} /></span> : null}
          {p.sourceDeleted ? <span data-testid={`trend-detail-deleted-${p.id}`}><StatusChip kind="sourceDeleted" size={size} testId={`trend-detail-status-${p.id}`} /></span> : null}
        </p>
      ) : null}
      {p.sourceDeleted ? (
        <p data-testid={`trend-deleted-note-${p.id}`}>{t('trends.details.deletedNote')}</p>
      ) : (
        <button type="button" className="btn btn-primary" data-testid={`trend-see-${p.id}`} aria-disabled={online ? undefined : 'true'} onClick={() => { if (online) onSee?.(p); }}>{online ? t('trends.details.see') : t('trends.offline')}</button>
      )}
    </section>
  );
}

/** TR-3: a dialog (web 360 and 768, and Calm) or a panel under the legend (Standard at 1280). Focus moves in on open; Escape and "Close" close it, and the host puts focus back on the point. */
export function PointDetails(p: PointDetailsProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
    titleRef.current?.focus({ preventScroll: true });
    return () => { if (d?.open) d.close(); };
  }, []);
  const body = (
    <>
      <div className="trend-details-head">
        <h2 id="trend-details-title" ref={titleRef} tabIndex={-1} data-testid="trend-details-title">{t('trends.details.title')}</h2>
        <button type="button" className="btn btn-outlined trend-close" data-testid="trend-details-close" onClick={p.onClose}>{t('trends.details.close')}</button>
      </div>
      {p.points.length > 1 ? <p className="note" role="status">{t('trends.details.stack', { count: p.points.length })}</p> : null}
      {p.points.map((pt) => <Card key={pt.id} p={pt} calm={p.calm} online={p.online} onSee={p.onSee} />)}
      <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />
    </>
  );
  if (p.panel) {
    return (
      <section ref={panelRef} className="trend-details trend-details--panel" data-testid="trend-details" role="region" aria-labelledby="trend-details-title"
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); p.onClose(); } }}>
        {body}
      </section>
    );
  }
  return (
    <dialog ref={dialogRef} className="trend-details trend-details--dialog" data-testid="trend-details" aria-labelledby="trend-details-title"
      onCancel={(e) => { e.preventDefault(); p.onClose(); }}>
      {body}
    </dialog>
  );
}
