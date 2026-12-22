import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Summary, SummaryCard as Card } from '@fhr/core';
import { SummaryIcon } from './Icons.tsx';
import { SummaryCardView } from './SummaryCard.tsx';
import { useSummary } from './SummaryProvider.tsx';

type Look = 'standard' | 'calm';

/** One section of cards with its heading and "Show all". "Show all" adds the rest in place; the button goes and focus moves to the first card added. */
function Section({ id, title, shown, all, hidden, more, look, personId, hrefOf }: { id: 'out' | 'latest'; title: string; shown: Card[]; all: Card[]; hidden: number; more: string; look: Look; personId: string; hrefOf?: (personId: string, code: string) => string }) {
  const [open, setOpen] = useState(false);
  const firstAdded = useRef<HTMLElement | null>(null);
  const cards = open ? all : shown;
  useEffect(() => { if (open) firstAdded.current?.focus(); }, [open]);
  return (
    <div className="summary-section" role="group" aria-labelledby={`summary-${id}-title`} data-testid={`summary-${id}`}>
      <h2 className="summary-heading" id={`summary-${id}-title`} data-testid={`summary-${id}-title`}>{title}</h2>
      <div className="summary-grid">
        {cards.map((c, i) => <SummaryCardView key={c.code} card={c} look={look} href={hrefOf?.(personId, c.code)} ref={i === shown.length ? (el) => { firstAdded.current = el; } : undefined} />)}
      </div>
      {!open && hidden > 0 ? <button type="button" className="btn btn-outlined summary-more" data-testid={`summary-${id}-more`} onClick={() => setOpen(true)}>{more}</button> : null}
    </div>
  );
}

function Content({ summary, look, personId, hrefOf }: { summary: Summary; look: Look; personId: string; hrefOf?: (personId: string, code: string) => string }) {
  const { t } = useTranslation();
  const outNone = summary.outAll.length === 0;
  return (
    <>
      {outNone ? (
        <div className="summary-section" role="group" aria-labelledby="summary-out-title" data-testid="summary-out">
          <h2 className="summary-heading" id="summary-out-title" data-testid="summary-out-title">{t('summary.outTitle')}</h2>
          <p className="summary-none" data-testid="summary-out-none"><SummaryIcon name="check" />{t('summary.outNone')}</p>
        </div>
      ) : <Section id="out" title={t('summary.outTitle')} shown={summary.out} all={summary.outAll} hidden={summary.outHidden} more={t('summary.outMore', { count: summary.outAll.length })} look={look} personId={personId} hrefOf={hrefOf} />}
      {summary.latestAll.length > 0 ? <Section id="latest" title={t('summary.latestTitle')} shown={summary.latest} all={summary.latestAll} hidden={summary.latestHidden} more={t('summary.latestMore', { count: summary.latestAll.length })} look={look} personId={personId} hrefOf={hrefOf} /> : null}
      {summary.waiting > 0 ? <p className="summary-note" data-testid="summary-waiting-more">{t('summary.waitingMore', { count: summary.waiting })}</p> : null}
    </>
  );
}

/** Home regions 3 and 4 (STORY-028): the Home person's summary. Draws nothing until a provider has the person (S5-0b seam). */
export function SummaryRegion({ look = 'standard' }: { look?: Look }) {
  const { t } = useTranslation();
  const s = useSummary();
  if (!s || s.personId === null) return null;
  const v = s.view;
  return (
    <div className={`summary summary--${look}`} data-testid="summary" key={s.personId}>
      {v.kind === 'loading' ? <p role="status" className="summary-note" data-testid="summary-loading">{t('summary.loading')}</p> : null}
      {v.kind === 'error' ? (
        <div role="alert" className="summary-state" data-testid="summary-error">
          <p>{t('common.loadFailed')}</p>
          <button type="button" className="btn btn-outlined" data-testid="summary-retry" onClick={s.retry}>{t('common.tryAgain')}</button>
        </div>
      ) : null}
      {v.kind === 'offline' ? (
        <div className="summary-state" data-testid="summary-offline">
          <p><SummaryIcon name="cloud_off" /> <strong>{t('family.needsConnection')}</strong></p>
          <p>{t('person.offlineHelp')}</p>
          <button type="button" className="btn btn-outlined" data-testid="summary-retry" onClick={s.retry}>{t('common.tryAgain')}</button>
        </div>
      ) : null}
      {v.kind === 'empty' ? <p className="summary-note" data-testid="summary-empty">{t('summary.empty')}</p> : null}
      {v.kind === 'empty_read' ? <p className="summary-note" data-testid="summary-empty-read">{t('summary.emptyRead')}</p> : null}
      {v.kind === 'waiting' ? (
        <div className="summary-waiting" data-testid="summary-waiting">
          <p><SummaryIcon name="pending_actions" /> {t('summary.waiting', { count: v.count })}</p>
          {s.mayConfirm === false ? <p data-testid="summary-waiting-by">{t('summary.waitingBy', { name: s.personName })}</p> : null}
        </div>
      ) : null}
      {v.kind === 'content' ? <Content summary={v.summary} look={look} personId={s.personId} hrefOf={s.trendHref} /> : null}
    </div>
  );
}
