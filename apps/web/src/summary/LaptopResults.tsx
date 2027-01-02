import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buildSeries, cardLabel, grouped, hasRangeLine, homeGroups, lineRowOf, newerSentence, rangeLine, reportNote, rowContext, type ChartRow, type HomeRow, type Summary, type SummarySource } from '@fhr/core';
import { RangeLine } from '../RangeLine.tsx';
import { wholeUnits } from '../Units.tsx';
import { AboutBars } from '../look/AboutBars.tsx';
import { Icon } from '../look/Icon.tsx';
import { LookChart } from '../look/LookChart.tsx';
import { Glyph } from '../look/Mark.tsx';
import { useRangeWords } from '../look/range-words.ts';
import { useRows } from '../look/useRows.ts';
import { SeeLink } from './SeeLink.tsx';
import { useTextEnv } from './SummaryCard.tsx';

export interface LaptopResultsProps {
  summary: Summary;
  rows?: readonly ChartRow[] | undefined;
  /** What is said where nothing is High or Low. */
  none: string;
  onOpen?: ((code: string) => void) | undefined;
  hrefOf?: ((code: string) => string) | undefined;
  /** To the page of the report the chosen value was read from. */
  onSee?: ((source: SummarySource) => void) | undefined;
  /** Back from a test's page: that row is chosen and has the focus. */
  focusCode: string | null;
}

/** Nobody has checked any of them (clinical and compliance decisions of 2 January 2027: one checked row, and the word stands on each of the others). */
export const allUnverified = (rows: readonly HomeRow[]): boolean => rows.length > 0 && rows.every((r) => r.card.unverified);

// between the parts of a row, so that its own text reads as words
const SP = ' ';

/**
 * Home's results on a laptop (STORY-133; components.md sections 3, 5 and 9): what is out of range as a list, the chosen test large beside it, and below them what is in range and what has no status.
 * A row is chosen by a press or with the arrow keys, which go through all lists; Tab goes to each list once. What a row says is the card's own sentence (core).
 */
export function LaptopResults(p: LaptopResultsProps) {
  const { t } = useTranslation();
  const env = useTextEnv();
  const rangeWords = useRangeWords();
  const g = homeGroups(p.summary);
  const all = [...g.out, ...g.inRange, ...g.other];
  const [picked, setPicked] = useState<string | null>(p.focusCode);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const chosen = all.find((r) => r.card.code === picked) ?? all[0];
  const { focusCode } = p;
  useEffect(() => { if (focusCode) root.current?.querySelector<HTMLElement>(`[data-testid="summary-card-${CSS.escape(focusCode)}"]`)?.focus(); }, [focusCode]);
  const onKeyDown = useRows(root, setPicked);
  if (!chosen) return null;

  const choose = (code: string) => {
    setPicked(code);
    // a low window: the large part may be above what is seen, and a press must show something
    const r = panel.current?.getBoundingClientRect();
    if (r && (r.bottom < 120 || r.top > window.innerHeight - 120)) panel.current?.scrollIntoView({ block: 'nearest' });
  };
  /** The words that stand in the row, in their order, then what a listener needs besides (WCAG 2.5.3). A value with a sign is said by core, with the sign in words. */
  const label = (r: HomeRow) => {
    const c = r.card; if (c.signed) return cardLabel(c, env);
    const out = g.out.includes(r); const other = g.other.includes(r);
    const paper = reportNote(c, env) ?? ''; const newer = newerSentence(c, env) ?? '';
    const words = [r.shortName, c.unverified ? t('status.unverified') : '', c.sourceDeleted ? t('status.sourceDeleted') : '', out || other ? paper : '', r.older && (out || other) ? t('look.older', { date: env.formatDate(r.date) }) : '', value(r), c.unit, other ? why(r) : rangeWords(c), out ? word(r) : '', out || other ? '' : paper, newer, out || other ? '' : t('status.inRange')];
    // what the paper says and the newer result stand in the row, so they are said with its words and not once more after them
    return [words.filter((x) => x !== '').join(' '), rowContext({ ...c, reportedText: null, newer: undefined }, r.shortName, env)].join(', ');
  };
  /** One stop for Tab in each list: the chosen row, else its first. */
  const option = (r: HomeRow, list: readonly HomeRow[]) => ({
    role: 'option', 'aria-selected': r === chosen, tabIndex: r === chosen || (!list.includes(chosen) && r === list[0]) ? 0 : -1,
    'data-testid': `summary-card-${r.card.code}`, 'data-code': r.card.code, 'aria-label': label(r), onClick: () => choose(r.card.code),
  } as const);
  // said once beside the heading, where nobody has checked any row under it; a row without a bar has no hollow mark, so it keeps the word
  const outUnverified = allUnverified(g.out); const inUnverified = allUnverified(g.inRange);
  const said = (r: HomeRow) => ((g.out.includes(r) && outUnverified) || (g.inRange.includes(r) && inUnverified)) && hasRangeLine(lineRowOf(r.card));
  const notes = (r: HomeRow, date = true) => (
    <>
      {r.card.unverified && !said(r) ? <> <span className="look-note look-note--ink2" data-testid={`summary-unverified-${r.card.code}`}>{t('status.unverified')}</span></> : null}
      {r.card.sourceDeleted ? <> <span className="look-note look-note--ink2" data-testid={`summary-deleted-${r.card.code}`}>{t('status.sourceDeleted')}</span></> : null}
      {date && reportNote(r.card, env) !== null ? <> <span className="look-note look-note--ink2" data-testid={`summary-report-${r.card.code}`}>{wholeUnits(reportNote(r.card, env)!)}</span></> : null}
      {date && r.older ? <> <span className="look-note" data-testid={`summary-date-${r.card.code}`}>{t('look.older', { date: env.formatDate(r.date) })}</span></> : null}
    </>
  );
  /**
   * A line of its own under the row, whatever row is chosen: a newer result could not be judged, so the High or Low above it may not be the latest state; and in a narrow row the number of the paper, where Home shows a converted one
   * (clinical review, 2 January 2027). The row's name says both (`rowContext`).
   */
  const under = (r: HomeRow, paper = false) => {
    const note = paper ? reportNote(r.card, env) : null; const newer = newerSentence(r.card, env);
    if (note === null && newer === null) return null;
    return (
      <>{SP}<span className="look-row__under">
        {note !== null ? <span data-testid={`summary-report-${r.card.code}`}>{wholeUnits(note)}</span> : null}{note !== null && newer !== null ? SP : null}
        {newer !== null ? <span data-testid={`summary-newer-${r.card.code}`}>{wholeUnits(newer)}</span> : null}
      </span></>
    );
  };
  const word = (r: HomeRow) => (r.card.status === 'high' ? t('status.high') : t('status.low'));
  const bar = (r: HomeRow, look: 'table' | 'small') => { const line = lineRowOf(r.card); return line ? <RangeLine {...line} look={look} unverified={r.card.unverified} width={look === 'table' ? 196 : 80} testId={`summary-rangeline-${r.card.code}`} /> : null; };
  const value = (r: HomeRow) => grouped(r.card.valueText);

  const small = (r: HomeRow, list: readonly HomeRow[]) => (
    <div key={r.card.code} className="look-row look-small" {...option(r, list)}>
      <span className="look-small__name"><span data-testid={`summary-name-${r.card.code}`}>{r.shortName}</span>{notes(r, false)}</span>{SP}
      <span data-testid={`summary-value-${r.card.code}`}>{value(r)}</span>{SP}
      <span className="look-unit" data-testid={`summary-unit-${r.card.code}`}>{wholeUnits(r.card.unit)}</span>{SP}
      <span className="look-small__bar">{bar(r, 'small')}<span className="look-tip">{rangeWords(r.card)}</span></span>
      {under(r, true)}
    </div>
  );
  const inRangeNow = g.inRange.filter((r) => !r.older);
  // each older day has its own line, so that no date is left to guess
  const olderDays = [...new Set(g.inRange.filter((r) => r.older).map((r) => r.date))];
  const why = (r: HomeRow) => (r.reason === 'unclear' ? t('look.notSure') : r.reason === 'printed_words' ? rangeWords(r.card) : t('look.noRange'));

  const c = chosen.card;
  const points = p.rows ? (buildSeries(p.rows.filter((r) => r.marker_code === c.code))[0]?.points ?? []) : [];
  const title = <>{chosen.shortName}{p.onOpen && !c.noTrend ? <Icon name="chevron-right" small /> : null}</>;
  const converted = c.printedRange || c.rangeText ? rangeLine(c, env) : null;
  const newer = newerSentence(c, env);

  return (
    <div ref={root} className="look-results" onKeyDown={onKeyDown}>
      <div className="look-split">
        <section aria-labelledby="summary-out-title" data-testid="summary-out">
          <h2 className={outUnverified ? 'look-heading look-heading--all' : 'look-heading'} id="summary-out-title" data-testid="summary-out-title">{t('summary.outTitle')}<AboutBars />{outUnverified ? <>{SP}<span className="look-note look-note--ink2" data-testid="summary-out-unverified">{t('look.allUnverified')}</span></> : null}</h2>
          {g.out.length === 0 ? <p className="look-none" data-testid="summary-out-none">{p.none}</p> : (
            <div role="listbox" aria-labelledby="summary-out-title">
              {g.out.map((r) => (
                <div key={r.card.code} className="look-row look-out" {...option(r, g.out)}>
                  <span className="look-out__name"><span data-testid={`summary-name-${r.card.code}`}>{r.shortName}</span>{notes(r)}</span>{SP}
                  <span className="look-out__value" data-testid={`summary-value-${r.card.code}`}>{value(r)}</span>{SP}
                  <span className="look-unit" data-testid={`summary-unit-${r.card.code}`}>{wholeUnits(r.card.unit)}</span>{SP}
                  <span className="look-out__bar">{bar(r, 'table')}</span>{SP}
                  <span className="look-out__range" data-testid={`summary-range-${r.card.code}`}>{rangeWords(r.card)}</span>{SP}
                  <span className={`look-out__status look-status--${r.card.status}`} data-testid={`summary-status-${r.card.code}`}>{hasRangeLine(lineRowOf(r.card)) ? null : <Glyph status={r.card.status} hollow={r.card.unverified} />}{word(r)}</span>
                  {under(r)}
                </div>
              ))}
            </div>
          )}
        </section>
        <article ref={panel} className="look-surface look-panel" aria-labelledby="look-panel-title" data-testid="summary-panel">
          <h3 id="look-panel-title">{p.onOpen && !c.noTrend ? <a className="look-panel__name" href={p.hrefOf?.(c.code) ?? '/trends'} data-testid="summary-panel-open" onClick={(e) => { e.preventDefault(); p.onOpen!(c.code); }}>{title}</a> : <span className="look-panel__name">{title}</span>}</h3>
          <p className="look-panel__value"><span className="look-hero" data-testid="summary-panel-value">{value(chosen)}</span> <span className="look-panel__unit">{wholeUnits(c.unit)}</span></p>
          <p className="look-panel__line">
            {chosen.reason === null ? <span className={`look-mark look-status--${c.status}`}><Glyph status={c.status} hollow={c.unverified} />{c.status === 'in_range' ? t('status.inRange') : word(chosen)}</span> : chosen.reason === 'unclear' ? <SeeLink card={c} onSee={p.onSee} testId="summary-panel-why" words={why(chosen)} /> : <span>{why(chosen)}</span>}
            {chosen.reason === 'printed_words' ? null : <span>{rangeWords(c)}</span>}
            {c.unverified ? <span>{t('status.unverified')}</span> : null}
            {c.sourceDeleted ? <span>{t('status.sourceDeleted')}</span> : null}
            <SeeLink card={c} onSee={p.onSee} testId="summary-panel-see" className="look-panel__date" />
          </p>
          {c.reportedText !== null ? <p className="look-panel__more" data-testid="summary-panel-reported">{wholeUnits(t('summary.reportedAs', { value: c.reportedText, unit: c.reportedUnit ?? '' }))}</p> : null}
          {converted ? <p className="look-panel__more">{wholeUnits(converted)}</p> : null}
          {newer ? <p className="look-panel__more" data-testid="summary-panel-newer">{wholeUnits(newer)}</p> : null}
          {points.length > 0 ? <LookChart name={c.name} points={points} testId="summary-panel-chart" /> : null}
        </article>
      </div>
      {g.inRange.length + g.other.length > 0 ? (
        <div className="look-rest">
          {g.inRange.length > 0 ? <h2 className={inUnverified ? 'look-heading look-heading--all' : 'look-heading'} id="summary-latest-title" data-testid="summary-latest-title">{t('look.inRange')}{inUnverified ? <>{SP}<span className="look-note look-note--ink2" data-testid="summary-latest-unverified">{t('look.allUnverified')}</span></> : null}</h2> : null}
          <div className="look-columns">
            {g.inRange.length > 0 ? (
              <div role="listbox" aria-labelledby="summary-latest-title" data-testid="summary-latest">
                {inRangeNow.map((r) => small(r, g.inRange))}
                {olderDays.map((d) => (
                  <div key={d} role="group" aria-label={t('look.older', { date: env.formatDate(d) })}>
                    <div className="look-sub" aria-hidden="true">{t('look.older', { date: env.formatDate(d) })}</div>
                    {g.inRange.filter((r) => r.older && r.date === d).map((r) => small(r, g.inRange))}
                  </div>
                ))}
              </div>
            ) : null}
            {g.other.length > 0 ? (
              <section aria-labelledby="summary-other-title" data-testid="summary-other">
                <h2 className="look-heading look-heading--in" id="summary-other-title">{t('look.other')}</h2>
                <div role="listbox" aria-labelledby="summary-other-title">
                  {g.other.map((r) => (
                    <div key={r.card.code} className="look-row look-small look-small--other" {...option(r, g.other)}>
                      <span className="look-small__name"><span data-testid={`summary-name-${r.card.code}`}>{r.shortName}</span>{notes(r)}</span>{SP}
                      <span data-testid={`summary-value-${r.card.code}`}>{value(r)}</span>{SP}
                      <span className="look-unit" data-testid={`summary-unit-${r.card.code}`}>{wholeUnits(r.card.unit)}</span>{SP}
                      <span className="look-small__why" data-testid={`summary-status-${r.card.code}`}>{why(r)}</span>
                      {under(r)}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
