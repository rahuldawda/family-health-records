import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { asksSample, groupButton, hintRuns, inGroups, paperForm, type CheckAllState, type CheckAllStore } from '@fhr/core';
import { PageTitle } from '../../Heading.tsx';
import { Icon } from '../../look/Icon.tsx';
import { PageTop } from '../../look/PageTop.tsx';
import { CheckCircle } from '../parts.tsx';
import type { Pictures } from '../pictures.ts';
import { CheckRow, type CheckRowProps, type RowActions } from './CheckRow.tsx';
import { useSaveBar, type CheckLayout } from './layout.ts';
import { stripFit } from './StripPicture.tsx';
import { useStrips } from './useStrips.ts';
import { doubtWords } from './words.ts';

export interface CheckPageProps {
  /** False while a form or a page stands in the list's place; the tab gets its title back when the list returns. */
  shown: boolean;
  state: CheckAllState; store: CheckAllStore; pictures: Pictures; documentId: string; about: string; online: boolean; layout: CheckLayout; footer: ReactNode;
  onBack: () => void; onFix: (id: string) => void; onPage: (id: string) => void; onMissing: () => void;
  /** "Check one at a time": today's screen, at the first row that waits. */
  onOneByOne: () => void;
  onReport: () => void;
  onRetry: () => void;
}
type Part = 'closely' | 'newTests' | 'clear';

/** How wide the picture of a row may be: measured on a row that is not seen, and the same for every row. That row comes with the values, after the page itself, so it is measured when it comes. */
function useStripWidth(): [(el: HTMLDivElement | null) => void, number] {
  const [el, ref] = useState<HTMLDivElement | null>(null);
  const [w, setW] = useState(300);
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => { const n = Math.floor(el.getBoundingClientRect().width); if (n > 0) setW(n); };
    read();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    watch?.observe(el);
    return () => watch?.disconnect();
  }, [el]);
  return [ref, w];
}

/** STORY-127: every waiting value of one report on one page. Rows in doubt come first and are ticked one by one; clearly read rows are ticked in small groups once they were looked at; one button saves. */
export function CheckPage(p: CheckPageProps) {
  const { t } = useTranslation();
  const { state: s, store, layout } = p;
  const { closely, newTests, clear } = s.rows;
  const order = useMemo(() => [...closely, ...newTests, ...clear].map((r) => r.value), [closely, newTests, clear]);
  const { strips, retry } = useStrips(p.pictures, p.documentId, order, s.values);
  const [measure, width] = useStripWidth();
  const waiting = order.filter((v) => !s.gone.has(v.id)).length;
  const ticked = s.ticked.size;
  const [bar, foot] = useSaveBar(`${ticked} ${s.left} ${s.saving} ${s.note?.k} ${p.online}`);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const { onFix, onPage } = p;
  const act = useMemo<RowActions>(() => ({
    tick: (id, on) => store.tick([id], on), undo: (id) => store.unmark(id), fix: onFix, page: onPage, retry,
    seen: (id) => setSeen((was) => (was.has(id) ? was : new Set([...was, id]))),
  }), [store, onFix, onPage, retry]);
  // after a save the focus goes to the line that says what happened, at the top of what is left
  const note = useRef<HTMLParagraphElement>(null);
  const said = useRef(s.noteSeq);
  useEffect(() => {
    if (s.noteSeq === said.current) return;
    said.current = s.noteSeq;
    if (s.note?.k === 'saved' || s.note?.k === 'done') { window.scrollTo?.(0, 0); note.current?.focus({ preventScroll: true }); }
  }, [s.noteSeq, s.note]);
  const jump = useCallback((part: Part) => { const h = document.getElementById(`check-${part}`); h?.scrollIntoView({ block: 'start' }); h?.focus({ preventScroll: true }); }, []);

  const title = s.status === 'ready' && s.note?.k !== 'done' && waiting > 0 ? t('checkAll.title', { count: waiting }) : t('reports.report.checkValues');
  const live = (rows: readonly { value: { id: string } }[]): number => rows.filter((r) => !s.gone.has(r.value.id)).length;
  const link = (part: Part, n: number, words: string) => (n === 0 ? null : <a className="check-jump" href={`#check-${part}`} data-testid={`check-jump-${part}`} onClick={(e) => { e.preventDefault(); jump(part); }}>{words}</a>);
  // one part only: the title has said how many there are, and there is nowhere to go to
  const jumps = s.status !== 'ready' || s.note?.k === 'done' || [closely, newTests, clear].filter((x) => live(x) > 0).length < 2 ? null : (
    <nav className="check-jumps" aria-label={t('checkAll.jump')}>
      {link('closely', live(closely), t('checkAll.jumpClosely', { count: live(closely) }))}
      {link('newTests', live(newTests), t('checkAll.jumpNew', { count: live(newTests) }))}
      {link('clear', live(clear), t('checkAll.jumpClear', { count: live(clear) }))}
    </nav>
  );
  // the look (STORY-133): one line with the arrow, the title, whose report it is and the ways to the three parts
  const head = !layout.calm ? (
    <PageTop heading={<PageTitle key={String(p.shown)} testId="check-title" docTitle={t('reports.report.checkValues')} className="look-top__title">{title}</PageTitle>} onBack={p.onBack} backTestId="check-back" actions={jumps}>
      <span className="look-top__note check-about" data-testid="check-about">{p.about}</span>
    </PageTop>
  ) : (
    <>
      <button type="button" className="btn btn-text btn-back" data-testid="check-back" onClick={p.onBack}>{t('common.back')}</button>
      <PageTitle key={String(p.shown)} testId="check-title" docTitle={t('reports.report.checkValues')}>{title}</PageTitle>
      <p className="check-about" data-testid="check-about">{p.about}</p>
    </>
  );
  const missing = (
    <section className="check-section" aria-labelledby="check-missing-title">
      <h2 id="check-missing-title" className="check-heading">{t('checkAll.missing.title')}</h2>
      <p className="check-sub">{t('checkAll.missing.look')}</p>
      <button type="button" className="btn btn-outlined check-btn check-add" data-testid="check-missing" onClick={p.onMissing}>{layout.calm ? null : <Icon name="plus" />}{t('checkAll.missing.add')}</button>
    </section>
  );
  if (s.status === 'loading') return <>{head}<p role="status" data-testid="check-loading">{t('checkAll.loading')}</p></>;
  if (s.status !== 'ready') return <>{head}<div role="alert" data-testid="check-error"><p>{t('checkAll.loadFailed')}</p><button type="button" className="btn btn-outlined check-btn" data-testid="check-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button></div>{p.footer}</>;
  if (s.note?.k === 'done') return <>{head}<div className="check-done"><p ref={note} tabIndex={-1} role="status" data-testid="check-done"><CheckCircle /> <strong>{t('checkAll.allDone')}</strong></p><button type="button" className="btn btn-primary" data-testid="check-see-report" onClick={p.onReport}>{t('checkAll.seeReport')}</button></div>{p.footer}</>;
  if (order.length === 0) return <>{head}<p role="status" data-testid="check-none">{t('checkAll.none')}</p>{missing}{p.footer}</>;

  const locked = s.saving > 0;
  const common = (v: CheckRowProps['value']) => ({ value: v, form: s.forms.get(v.id), ticked: s.ticked.has(v.id), seen: seen.has(v.id), gone: s.gone.has(v.id), locked, strip: strips.get(v.id), width, layout, foot: foot.bar, act });
  /** A heading of the paper is shown over the first of the neighbours that stand under it. */
  const headed = (rows: readonly { value: CheckRowProps['value'] }[], i: number): boolean => { const a = rows[i]!.value; const b = rows[i - 1]?.value; return !b || a.pageNo !== b.pageNo || (a.printedHeading ?? '').trim() !== (b.printedHeading ?? '').trim(); };
  const columns = layout.columns ? <div className="check-columns" aria-hidden="true"><span>{t('checkAll.onPaper')}</span><span>{t('checkAll.appRead')}</span><span>{t('checkAll.areSame')}</span></div> : null;
  const groups = inGroups(clear, layout.group);
  // the rows of the first two parts: what to check is said once above neighbours that share it
  const rowsOf = (group: 'closely' | 'newTests', rows: typeof closely | typeof newTests) => {
    const asked = rows.map((r) => { const form = s.forms.get(r.value.id); return r.askSample === true && form?.kind !== 'notResult' && asksSample(r.value, paperForm(r.value, form)); });
    const doubts = hintRuns(rows.map((r) => (r.doubt ? doubtWords(t, r.doubt, r.value) : null)));
    const asks = hintRuns(asked.map((a) => (a ? 'sample' : null)));
    return <ul className="check-rows">{rows.map((r, i) => <CheckRow key={r.value.id} {...common(r.value)} group={group} doubt={r.doubt} doubtAt={doubts[i]} askAt={asks[i]} apart={i > 0 && !doubts[i] && !asks[i] && Boolean(doubts[i - 1] ?? asks[i - 1])} tick={r.tick} headed={headed(rows, i)} labels={i === 0} />)}</ul>;
  };
  const pictureOf = (id: string): 'loading' | 'ready' | 'failed' => { const x = strips.get(id); return x === undefined ? 'loading' : x === 'failed' || stripFit(x.cut, width, layout.rem, layout.calm, layout.columns).k === 'small' ? 'failed' : 'ready'; };
  const problem = s.note?.k === 'partly' ? t('checkAll.partly', { saved: t('checkAll.savedCount', { count: s.note.saved }), kept: t('checkAll.keptCount', { count: s.note.kept }) })
    : s.note?.k === 'failed' ? t('review.saveFailed') : s.note?.k === 'limit' ? t('checkAll.tooMany') : s.note?.k === 'refused' ? t('review.refused') : null;
  const rowsLine = (gi: number) => {
    const from = groups.slice(0, gi).reduce((n, x) => n + x.length, 0) + 1; const count = groups[gi]!.length;
    return <p className="check-sub" data-testid={`check-group-rows-${gi + 1}`}>{count === 1 ? t('checkAll.rowOf', { n: from }) : t('checkAll.rowsOf', { from, to: from + count - 1 })}</p>;
  };
  const one = <button type="button" className="btn btn-text check-one" data-testid="check-one-by-one" onClick={p.onOneByOne}>{t('checkAll.oneByOne')}</button>;
  return (
    <div className="check-list-page" style={{ '--check-foot': `${foot.bar}px` } as React.CSSProperties}>
      {head}
      <div className="check-start">
        <p className="check-intro" data-testid="check-intro">{t('checkAll.intro')}</p>
        {layout.calm ? null : one}
      </div>
      {s.note?.k === 'saved' ? <p ref={note} tabIndex={-1} role="status" className="check-note" data-testid="check-saved">{t('checkAll.checkedCount', { count: s.note.saved })}</p> : null}
      {layout.calm ? <>{jumps}{one}</> : null}
      <div className="check-card check-measure" aria-hidden="true"><div className="check-item"><div className="check-paper" ref={measure} /></div></div>
      {closely.length > 0 ? (
        <section className="check-section" aria-labelledby="check-closely">
          <div className="check-head">
            <h2 id="check-closely" tabIndex={-1} className="check-heading">{t('checkAll.closely')}</h2>
            {layout.calm ? <p className="check-sub">{t('checkAll.closelyLine')}</p> : null}
          </div>
          <div className="check-card">{columns}{rowsOf('closely', closely)}</div>
        </section>
      ) : null}
      {newTests.length > 0 ? (
        <section className="check-section" aria-labelledby="check-newTests">
          <div className="check-head">
            <h2 id="check-newTests" tabIndex={-1} className="check-heading">{t('checkAll.newTests')}</h2>
            {layout.calm ? <p className="check-sub">{t('checkAll.newTestsLine')}</p> : null}
          </div>
          <div className="check-card">{columns}{rowsOf('newTests', newTests)}</div>
        </section>
      ) : null}
      {groups.length > 0 ? (
        <section className="check-section" aria-labelledby="check-clear">
          <div className="check-head">
            <h2 id="check-clear" tabIndex={-1} className="check-heading">{t('checkAll.clear')}</h2>
            {rowsLine(0)}
          </div>
          {groups.map((g, gi) => {
            const b = groupButton(g.map((r) => r.value.id), { ticked: s.ticked, forms: s.forms, gone: s.gone, picture: pictureOf, seen: (id) => seen.has(id) });
            return (
              <div key={g[0]!.value.id} className="check-group" data-testid={`check-group-${gi + 1}`}>
                {gi > 0 && !layout.columns ? <p className="check-heading" aria-hidden="true">{t('checkAll.clear')}</p> : null}
                {gi > 0 ? rowsLine(gi) : null}
                {g[0]!.heading === undefined ? null : <p className="check-doubt" data-testid={`check-group-heading-${gi + 1}`}>{layout.calm ? <span aria-hidden="true">{t('common.iconInfo')}</span> : <Icon name="circle-alert" />}<span>{t('checkAll.underHeading', { heading: g[0]!.heading })}</span></p>}
                <div className="check-card">
                  {gi === 0 ? columns : null}
                  <ul className="check-rows">{g.map((r, i) => <CheckRow key={r.value.id} {...common(r.value)} group="clear" tick headed={headed(g, i)} labels={i === 0} />)}</ul>
                  {b ? (
                    <div className="check-group-foot">
                      {b.k === 'ticked' ? <p role="status" data-testid={`check-group-line-${gi + 1}`}>{t('checkAll.groupTicked', { count: b.n })}</p> : b.k === 'tick' ? <p data-testid={`check-group-line-${gi + 1}`}>{t('checkAll.groupSeen')}</p> : null}
                      {b.k === 'look' ? <button type="button" className="btn btn-outlined check-btn" aria-disabled="true" data-testid={`check-group-button-${gi + 1}`}>{t('checkAll.groupLook', { count: b.n })}</button>
                        : b.k === 'tick' ? <button type="button" className="btn btn-outlined check-btn" aria-disabled={locked || undefined} data-testid={`check-group-button-${gi + 1}`} onClick={() => store.tick(b.ids, true)}>{b.others ? t('checkAll.groupOthers', { count: b.ids.length }) : t('checkAll.groupAll', { count: b.ids.length })}</button>
                          : b.undo.length > 0 ? <button type="button" className="btn btn-outlined check-btn" aria-disabled={locked || undefined} data-testid={`check-group-button-${gi + 1}`} onClick={() => store.tick(b.undo, false)}>{t('checkAll.groupUntick')}</button> : null}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </section>
      ) : null}
      {missing}
      {p.footer}
      <div ref={bar} className={foot.stays ? 'check-bar check-bar--stays' : 'check-bar'} data-testid="check-bar" style={foot.stays ? { bottom: `${foot.above}px` } : undefined}>
        {problem ? <p role="alert" className="error-text check-bar-note" data-testid="check-problem">{problem}</p> : null}
        {p.online ? null : <p role="status" className="check-bar-note" data-testid="check-offline">{t('checkAll.offline')}</p>}
        <p className="check-count" role="status" data-testid="check-count">{ticked === 0 ? t('checkAll.tickFirst') : <><strong>{t('checkAll.tickedCount', { count: ticked })}</strong> {t('checkAll.leftWord', { count: waiting - ticked })}</>}</p>
        <button type="button" className="btn btn-primary" data-testid="check-save" aria-disabled={ticked === 0 || locked || !p.online || undefined} onClick={() => { if (ticked > 0 && !locked && p.online) void store.save(); }}>
          {locked ? t('checkAll.saving', { count: s.saving }) : ticked === 0 ? t('review.change.save') : t('checkAll.save', { count: ticked })}
        </button>
      </div>
    </div>
  );
}
