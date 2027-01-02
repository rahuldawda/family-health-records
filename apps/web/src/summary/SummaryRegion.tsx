import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { lineRowOf, type ChartRow, type Summary, type SummaryCard as Card, type SummarySource, type SummaryView } from '@fhr/core';
import { RangeLineNote } from '../RangeLineNote.tsx';
import { Icon } from '../look/Icon.tsx';
import { LoadingRows } from '../look/LoadingRows.tsx';
import { SummaryIcon } from './Icons.tsx';
import { LaptopResults } from './LaptopResults.tsx';
import { PhoneResults } from './PhoneResults.tsx';
import { SummaryCardView } from './SummaryCard.tsx';
import { takeReturnFocus } from './trend-entry.ts';
import type { SummaryPage } from './SummaryProvider.tsx';

type Look = 'standard' | 'calm';
export interface SummaryRegionProps {
  view: SummaryView;
  look?: Look;
  /** Standard on a laptop: the results as lists with the chosen one large beside them (STORY-133), not as cards. */
  laptop?: boolean;
  /** Standard on a phone: the same three groups as rows, each the way to its test (STORY-133). */
  phone?: boolean;
  /** Replaces the dictionary's plain name of a test (a name is drawn as text, never as markup). */
  names?: Readonly<Record<string, string>>;
  /** True while the Values to check card below shows this person's count: the line under the last section is then not drawn. The one under "No High or Low results" always is. */
  cardShowsCount?: boolean;
  /** Who may check waiting values: "Check them" needs `canConfirm` and `onCheck` (S5-A11); "Waiting for <by> to check them." shows when `by` is set and the person may not. */
  waiting?: { by?: string | null; canConfirm?: boolean; onCheck?: () => void };
  /** Opens a card's trend. With it a card is one link (with `hrefOf`) or one button; without it a card is plain text, never a dead link. */
  onOpenCard?: (code: string) => void;
  hrefOf?: (code: string) => string;
  /** DF-4 for the value a card shows (AC-8); without it no card offers "See on report". */
  page?: SummaryPage;
  /** Set by the region itself: a card's "See on report" was pressed. */
  onSee?: (source: SummarySource) => void;
  onRetry?: () => void;
  /** Opens the Reports tab, where values that cannot be shown here are still to be read. */
  onOpenReports?: () => void;
  /** True when the device says it is online. Calm then offers "Try again" after a failed read (a weak signal: nothing else would start a new one). */
  online?: boolean;
  /** For the markup of the state after "Show all" (the press itself is proved in the browser). */
  initiallyExpanded?: { out?: boolean; latest?: boolean };
}

/** One section of cards with its heading and "Show all". "Show all" adds the rest in place; the button goes and focus moves to the first card added. */
function Section({ id, title, shown, all, hidden, more, moreSpoken, look, props, startOpen, focusCode }: { focusCode: string | null; id: 'out' | 'latest'; title: string; shown: Card[]; all: Card[]; hidden: number; more: string; /** What a screen reader hears, where the words alone are short because the heading says the rest. */ moreSpoken?: string; look: Look; props: SummaryRegionProps; startOpen: boolean }) {
  // coming back from a card that "Show all" had added: the section opens again first, so that card exists to be focused
  const hiddenFocus = focusCode !== null && !shown.some((c) => c.code === focusCode) && all.some((c) => c.code === focusCode);
  const [open, setOpen] = useState(startOpen || hiddenFocus);
  useEffect(() => { if (focusCode) document.querySelector<HTMLElement>(`[data-testid="summary-card-${CSS.escape(focusCode)}"]`)?.focus(); }, [focusCode]);
  const pressed = useRef(false);
  const firstAdded = useRef<HTMLElement | null>(null);
  const cards = open ? all : shown;
  useEffect(() => { if (open && pressed.current) firstAdded.current?.focus(); }, [open]);
  return (
    <div className="summary-section" role="group" aria-labelledby={`summary-${id}-title`} data-testid={`summary-${id}`}>
      <h2 className="summary-heading" id={`summary-${id}-title`} data-testid={`summary-${id}-title`}>{title}</h2>
      <div className="summary-grid">
        {cards.map((c, i) => {
          const card = props.names?.[c.code] !== undefined ? { ...c, name: props.names[c.code]! } : c;
          return <SummaryCardView key={c.code} card={card} look={look} href={props.onOpenCard && !c.noTrend ? props.hrefOf?.(c.code) : undefined} onOpen={props.onOpenCard && !c.noTrend ? () => props.onOpenCard?.(c.code) : undefined} ref={i === shown.length ? (el) => { firstAdded.current = el; } : undefined} online={props.online !== false} onSee={props.onSee && c.source ? () => props.onSee?.(c.source!) : undefined} />;
        })}
      </div>
      {!open && hidden > 0 ? <button type="button" className="btn btn-outlined summary-more" data-testid={`summary-${id}-more`} aria-label={moreSpoken} onClick={() => { pressed.current = true; setOpen(true); }}>{more}</button> : null}
    </div>
  );
}

function Content({ summary, rows, look, props, focusCode }: { summary: Summary; rows?: readonly ChartRow[] | undefined; look: Look; props: SummaryRegionProps; focusCode: string | null }) {
  const { t } = useTranslation();
  const waitingLine = summary.waiting > 0 ? <p className="summary-note" data-testid="summary-waiting-more">{t('summary.waitingMore', { count: summary.waiting })}</p> : null;
  if (props.laptop || props.phone) {
    const none = summary.unclear > 0 ? t('summary.outNoneUnclear', { count: summary.unclear }) : t('summary.outNone');
    return (
      <>
        <NotShownFlagged count={summary.notShownFlagged} />
        {props.phone ? <PhoneResults summary={summary} none={summary.notShownFlagged > 0 ? '' : none} onOpen={props.onOpenCard} hrefOf={props.hrefOf} onSee={props.onSee} focusCode={focusCode} />
          : <LaptopResults summary={summary} rows={rows} none={summary.notShownFlagged > 0 ? '' : none} onOpen={props.onOpenCard} hrefOf={props.hrefOf} onSee={props.onSee} focusCode={focusCode} />}
        {props.cardShowsCount ? null : waitingLine}
      </>
    );
  }
  // "No High or Low in the latest results." would mislead beside a High or Low value that is not drawn: that heading and line then go
  return (
    <>
      <NotShownFlagged count={summary.notShownFlagged} />
      {summary.outAll.length === 0 && summary.notShownFlagged > 0 ? waitingLine : summary.outAll.length === 0 ? (
        <div className="summary-section" role="group" aria-labelledby="summary-out-title" data-testid="summary-out">
          <h2 className="summary-heading" id="summary-out-title" data-testid="summary-out-title">{t('summary.outTitle')}</h2>
          {/* no tick: nothing here says all is well. What still waits is said straight away, before "Latest results" */}
          <p className="summary-none" data-testid="summary-out-none">{summary.unclear > 0 ? t('summary.outNoneUnclear', { count: summary.unclear }) : t('summary.outNone')}</p>
          {waitingLine}
        </div>
      ) : <Section focusCode={focusCode} id="out" title={t('summary.outTitle')} shown={summary.out} all={summary.outAll} hidden={summary.outHidden} more={t('summary.outMore', { count: summary.outAll.length })} moreSpoken={t('summary.outMoreSpoken', { count: summary.outAll.length })} look={look} props={props} startOpen={props.initiallyExpanded?.out === true} />}
      {summary.latestAll.length > 0 ? <Section focusCode={focusCode} id="latest" title={t('summary.latestTitle')} shown={summary.latest} all={summary.latestAll} hidden={summary.latestHidden} more={t('summary.latestMore', { count: summary.latestAll.length })} look={look} props={props} startOpen={props.initiallyExpanded?.latest === true} /> : null}
      <RangeLineNote rows={[...summary.outAll, ...summary.latestAll].map(lineRowOf)} testId="summary-bar-note" />
      {summary.outAll.length > 0 && !props.cardShowsCount ? waitingLine : null}
    </>
  );
}

/** Checked High or Low values that no card can show: always first, and never left out. */
function NotShownFlagged({ count }: { count: number }) {
  const { t } = useTranslation();
  if (count <= 0) return null;
  return (
    <div className="summary-waiting" data-testid="summary-not-shown-flagged">
      <p className="summary-note"><SummaryIcon name="info" id="summary-not-shown-flagged-icon-info" />{t('summary.notShownFlagged', { count })}</p>
    </div>
  );
}

/** Home regions 3 and 4 (STORY-028): the summary of the person Home shows, from a `view` that @fhr/core built. Draws what it is given and nothing else. */
export function SummaryRegion(props: SummaryRegionProps) {
  const { t } = useTranslation();
  const { view: v, look = 'standard', waiting } = props;
  const modern = props.laptop || props.phone;
  // back from a trend opened with a card: that card is focused, once, when the cards are on screen
  const [focusCode] = useState(() => takeReturnFocus());
  // Focus stays in the summary when what had it goes away: Retry (gone while loading), or a card that a new read moved or removed. React sends no blur for a removed node, so `held` still names it.
  const root = useRef<HTMLDivElement>(null);
  const held = useRef<string | null>(null);
  const retrying = useRef(false);
  const retry = () => { retrying.current = true; props.onRetry?.(); };
  // DF-4 lies over Home, which stays as it was; it is held here so that a new read of the values does not close it
  const [seeing, setSeeing] = useState<SummarySource | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    const retried = retrying.current;
    if (v.kind !== 'loading') retrying.current = false;
    if (!el || (!retried && held.current === null)) return;
    if (document.activeElement && document.activeElement !== document.body) return; // focus is somewhere: it stays there
    const same = retried ? null : el.querySelector<HTMLElement>(`[data-testid="${held.current}"]`);
    const target = same ?? el.querySelector<HTMLElement>('[data-testid="summary-retry"]') ?? el.querySelector<HTMLElement>('h2, p');
    if (!target) return;
    if (target.tagName !== 'BUTTON' && !target.hasAttribute('href')) target.tabIndex = -1; // a heading or a line of text takes focus from script only
    target.focus({ preventScroll: true });
  }, [v]);
  return (
    <div
      className={`summary summary--${look}`} data-testid="summary" ref={root}
      onFocus={(e) => { held.current = e.target.getAttribute('data-testid'); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) held.current = null; }}
    >
      {v.kind === 'loading' ? <p role="status" className="summary-note" data-testid="summary-loading">{modern ? t('look.loading') : t('summary.loading')}</p> : null}
      {v.kind === 'loading' && modern ? <LoadingRows /> : null}
      {v.kind === 'error' ? (
        <div role="alert" className="summary-state" data-testid="summary-error">
          <p>{modern ? <Icon name="circle-alert" /> : null}{modern ? t('look.failed') : t('common.loadFailed')}</p>
          <button type="button" className="btn btn-outlined" data-testid="summary-retry" onClick={retry}>{t('common.tryAgain')}</button>
        </div>
      ) : null}
      {v.kind === 'offline' ? (
        // Calm with the device offline says only "Needs a connection": the shell's own banner carries the rest and the summary reads again by itself when the connection returns.
        // When the device says it is online (the read failed on a weak signal) that return never comes, so Calm offers "Try again".
        <div className="summary-state" data-testid="summary-offline">
          <p className="summary-note">{modern ? <Icon name="wifi-off" /> : <SummaryIcon name="cloud_off" id="summary-offline-icon-cloud_off" />}<strong>{t('family.needsConnection')}</strong></p>
          {look === 'calm' && !props.online ? null : <button type="button" className="btn btn-outlined" data-testid="summary-retry" onClick={retry}>{t('common.tryAgain')}</button>}
        </div>
      ) : null}
      {v.kind === 'empty' ? <p className="summary-note" data-testid="summary-empty">{look === 'calm' ? t('calm.tab.noResults') : t('summary.empty')}</p> : null}
      {v.kind === 'empty_read' ? <p className="summary-note" data-testid="summary-empty-read">{t('summary.emptyRead')}</p> : null}
      {v.kind === 'not_shown' ? (v.flagged > 0 ? <NotShownFlagged count={v.flagged} /> : <div data-testid="summary-not-shown"><p className="summary-note">{t('summary.notShown')}</p>{props.onOpenReports ? <button type="button" className="btn btn-outlined" data-testid="summary-open-reports" onClick={props.onOpenReports}>{t('summary.openReports')}</button> : null}</div>) : null}
      {v.kind === 'waiting' ? <NotShownFlagged count={v.flagged ?? 0} /> : null}
      {v.kind === 'waiting' ? (
        <div className="summary-waiting" data-testid="summary-waiting">
          <p className="summary-note"><SummaryIcon name="pending_actions" id="summary-waiting-icon-pending_actions" />{t('summary.waiting', { count: v.count })}</p>
          {waiting?.canConfirm && waiting.onCheck ? <button type="button" className="btn btn-primary" data-testid="summary-waiting-check" onClick={waiting.onCheck}>{t('summary.waitingCheck', { count: v.count })}</button> : null}
          {!waiting?.canConfirm && waiting?.by ? <p data-testid="summary-waiting-by">{t('summary.waitingBy', { name: waiting.by })}</p> : null}
        </div>
      ) : null}
      {v.kind === 'content' ? <Content summary={v.summary} rows={v.rows} look={look} props={{ ...props, onSee: props.page ? setSeeing : undefined }} focusCode={focusCode} /> : null}
      {/* a modal dialog: last inside the summary, so focus that returns from it is still the summary's */}
      {seeing && props.page ? props.page(seeing, { close: () => setSeeing(null), opener: null, look, online: props.online !== false }) : null}
    </div>
  );
}
