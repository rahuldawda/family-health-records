import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { keepSign, dayMonthYear, type Point } from '@fhr/core';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { wholeUnits } from '../Units.tsx';

/** One result: what the card shows (the host builds it from the series and the report row). */
export interface DetailCard {
  point: Point; markerName: string; valueText: string; unit: string;
  /** The lab or hospital, when known. */
  lab: string | null;
  /** The report's own date, when known. */
  docDate: string | null;
  /** Only when the report's unit differed from the unit shown (STORY-094 AC2); `printedRange` is the printed range in words with its unit. */
  reported: { text: string; unit: string; printedRange: string | null } | null;
  /** "Report range under 100 mg/dL", or null when the report printed none. */
  rangeText: string | null;
  /** STORY-114: corrected after it was in the chart. */
  corrected?: boolean;
  /** STORY-127: a person added it; the app did not read it. */
  typed?: boolean;
  /** "Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026". */
  correctLabel?: string;
}

export interface PointDetailsProps {
  cards: DetailCard[]; calm?: boolean; online: boolean;
  /** At 1280 in Standard the details are a panel under the legend, not a dialog (the chart stays visible). */
  panel?: boolean;
  onClose: () => void;
  /** Opens the report page (S5-B10 supplies it, v1.1); the id of a value is all it needs. Without it there is no "See on report": no button leads nowhere (NAVIGATION 11.1). */
  onSee?: (pointId: string) => void;
  /** STORY-114: opens the sheet of one value. Only for a person who may correct. */
  onCorrect?: (pointId: string) => void;
}

function Card({ c, calm, online, onSee, onCorrect }: { c: DetailCard; calm: boolean; online: boolean; onSee?: (pointId: string) => void; onCorrect?: (pointId: string) => void }) {
  const { t } = useTranslation();
  const size = calm ? 'calm' : 'standard';
  const p = c.point;
  return (
    <section className="trend-card" data-testid={`trend-detail-${p.id}`} aria-label={c.markerName}>
      <p className="trend-card-name"><strong>{wholeUnits(c.markerName)}</strong></p>
      <p className="note" data-testid={`trend-detail-date-${p.id}`}>{dayMonthYear(p.date)}</p>
      <p className="trend-value" data-testid={`trend-detail-value-${p.id}`}>{c.valueText} {wholeUnits(c.unit)}</p>
      <p><RangeStatus none={!!p.unread} state={p.status} size={size} testId={`trend-detail-status-${p.id}`} sourceDeleted={p.sourceDeleted} deletedIds={{ words: `trend-detail-deleted-${p.id}` }} /></p>
      {c.rangeText ? <p data-testid={`trend-detail-range-${p.id}`}>{wholeUnits(keepSign(c.rangeText))}</p> : null}
      {c.lab ? <p data-testid={`trend-detail-lab-${p.id}`}>{c.lab}</p> : null}
      {c.reported ? (
        <p data-testid={`trend-detail-reported-${p.id}`}>
          {wholeUnits(t('trends.details.reported', { value: c.reported.text, unit: c.reported.unit }))}
          {c.reported.printedRange ? <><br />{wholeUnits(t('trends.details.printed', { range: c.reported.printedRange }))}</> : null}
        </p>
      ) : null}
      {!p.verified || c.corrected || c.typed ? (
        <p className="trend-chips">
          {!p.verified ? <span data-testid={`trend-detail-unverified-${p.id}`}><StatusChip kind="unverified" size={size} testId={`trend-detail-status-${p.id}`} /></span> : null}
          {c.typed ? <StatusChip kind="typed" size={size} testId={`trend-detail-status-${p.id}`} /> : null}
          {c.corrected ? <StatusChip kind="corrected" size={size} testId={`trend-detail-status-${p.id}`} /> : null}
        </p>
      ) : null}
      {p.sourceDeleted ? (
        <p data-testid={`trend-deleted-note-${p.id}`}>{t('trends.details.deletedNote')}</p>
      ) : onSee ? (
        <button type="button" className="btn btn-primary" data-testid={`trend-see-${p.id}`} aria-disabled={online ? undefined : 'true'} aria-label={online ? t('reports.values.seeName', { test: c.markerName, date: dayMonthYear(p.date) }) : undefined} onClick={() => { if (online) onSee(p.id); }}>{online ? t('trends.details.see') : t('trends.offline')}</button>
      ) : null}
      {onCorrect ? (
        <>
          <button type="button" className="btn btn-outlined trend-correct" data-testid={`trend-change-${p.id}`} aria-label={online ? c.correctLabel : undefined} aria-disabled={online ? undefined : 'true'} onClick={() => { if (online) onCorrect(p.id); }}>{t('changes.correct')}</button>
          {online ? null : <p className="note">{t('changes.offline')}</p>}
        </>
      ) : null}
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
  // The panel (1280) is in the page, under the legend: bring it to where the person is looking, also when another point replaces its content. As little scrolling as will do; no animation.
  const shownIds = p.cards.map((c) => c.point.id).join(' ');
  // The first card, then the title (not the whole panel: its footer would scroll the chart away).
  useEffect(() => { for (const sel of ['.trend-card', '.trend-details-head']) panelRef.current?.querySelector(sel)?.scrollIntoView?.({ block: 'nearest' }); }, [shownIds]);
  const body = (
    <>
      <div className="trend-details-head">
        <h2 id="trend-details-title" ref={titleRef} tabIndex={-1} data-testid="trend-details-title">{t('trends.details.title')}</h2>
        <button type="button" className="btn btn-outlined trend-close" data-testid="trend-details-close" onClick={p.onClose}>{t('trends.details.close')}</button>
      </div>
      {p.cards.length > 1 ? <p className="note">{t('trends.details.stack', { count: p.cards.length })}</p> : null}
      {p.cards.map((c) => <Card key={c.point.id} c={c} calm={p.calm === true} online={p.online} onSee={p.onSee} onCorrect={p.onCorrect} />)}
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
