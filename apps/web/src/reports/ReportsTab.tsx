import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { choosablePeople, everyonePeople, mayAnswerFor, stateFor, UNDATED, type ChoicePerson, type FamilyApi, type PersonChoiceController, type ReportsListController, type RoleWord } from '@fhr/core';
import { PersonBar, PersonLoadState } from '../person/PersonBar.tsx';
import { usePersonChoice } from '../person/usePersonChoice.ts';
import { PageTitle } from '../Heading.tsx';
import { PageTop } from '../look/PageTop.tsx';
import { useSteady } from '../home/steady.ts';
import { LoadingRows } from '../look/LoadingRows.tsx';
import { Nothing } from '../look/Nothing.tsx';
import { useFamilyRole } from '../useFamilyRole.ts';
import { pendingFocusIs, restoreFocus } from './focus.ts';
import { useMinWidth, useReportsList } from './hooks.ts';
import { StackedRow, TableRow } from './ReportRow.tsx';
import { YearSheet } from './YearSheet.tsx';
import './reports.css';

export interface ReportsContentProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  online: boolean;
  look: 'standard' | 'calm';
  choice: PersonChoiceController;
  /** The way into "Add a report" from the host (the Reports tab shows it for roles that may add; not for a Viewer). */
  addReport?: ReactNode;
  /** The same entry for a list with nothing in it, where it stands under the words and not in the top line (STORY-133 AC23). `onEmpty` tells whether that is so. */
  emptyEntry?: ReactNode; onEmpty?: (empty: boolean) => void;
  role: RoleWord | 'loading' | null;
  /** Standard draws the title here; Calm's tab draws its own. */
  title?: ReactNode;
}

const yearWord = (y: string, undated: string): string => (y === UNDATED ? undated : y);

/** DF-1 Reports: the content under the title, shared by the Standard tab and the Calm tab. All decisions are in core (`createReportsList`); this draws what it says. */
export function ReportsContent(p: ReportsContentProps) {
  const { t } = useTranslation();
  const pc = usePersonChoice(p.choice);
  const list: ReportsListController = useReportsList(p.api, p.token, p.choice);
  const kept = useSyncExternalStore(list.subscribe, list.state, list.state);
  const wide = useMinWidth(48) && p.look === 'standard';
  const [sheet, setSheet] = useState(false);

  // The Reports choice is known once the people and the stored choice have loaded (no person content before that).
  const resolved = pc.status === 'ready' ? p.choice.resolve('reports') : null;
  const personId = resolved?.personId ?? null;
  const everyone = resolved?.everyone === true;
  const ids = everyone ? everyonePeople(pc.people).map((x) => x.id) : personId ? [personId] : null;
  const scopeKey = resolved ? (everyone ? `everyone:${ids?.join(',')}` : `person:${personId}`) : null;
  // Someone whose status is unknown is left out of "Everyone", and the list says so: it names nobody and gives no number (STORY-058).
  const leftOut = everyone && everyonePeople(pc.people).length < choosablePeople(pc.people).length;
  // After "Try again": say that it is loading, and when the line goes, move focus to the page title. A read nobody asked for does neither.
  const asked = useRef(false);
  const [pressed, setPressed] = useState(false);
  if (pressed && resolved && !leftOut) setPressed(false);
  const retrying = leftOut && pressed && pc.refresh === 'loading';
  const tryAgain = () => { asked.current = true; setPressed(true); void p.choice.refreshPeople(); };
  useEffect(() => {
    if (!asked.current || leftOut || !resolved) return;
    asked.current = false;
    // Only when focus went with the line: never pull it away from something the person has moved to since.
    if (everyone && (!document.activeElement || document.activeElement === document.body)) document.querySelector<HTMLElement>('[data-testid="reports-title"]')?.focus();
  }, [leftOut, resolved, everyone]);
  const st = stateFor(kept, scopeKey);
  const { load } = list;
  // The kept list is used only when the person comes Back from a report they opened from it; every other way into the tab reads the reports again (a report added meanwhile shows).
  const keep = useRef(pendingFocusIs('reports-row-'));
  useEffect(() => {
    if (!scopeKey || !ids) return;
    const reload = !keep.current;
    keep.current = false;
    void load({ profileIds: ids, key: scopeKey }, reload);
    // The scope key is the whole input: the ids come from it.
  }, [scopeKey, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back online after a list that could not load: load again by itself, once per return.
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && (st.status === 'offline' || st.older === 'offline')) void list.retry();
    if (returned && leftOut) void p.choice.refreshPeople();
  }, [p.online, st.status, st.older, list, leftOut, p.choice]);

  // Focus: back from a report (the row that opened it), after "Show older reports" (the first new row), after a year is chosen (its heading).
  useEffect(() => { if (st.status === 'ready') restoreFocus(); }, [st.status]);
  const seen = useRef(st.focus.seq);
  useEffect(() => {
    if (st.focus.seq === seen.current) return;
    seen.current = st.focus.seq;
    const f = st.focus.target;
    if (!f) return;
    const el = document.querySelector<HTMLElement>(f.kind === 'row' ? `[data-testid="reports-row-${f.id}"]` : `[data-testid="reports-year-${f.year}"]`);
    el?.focus();
  }, [st.focus]);

  const names = new Map<string, ChoicePerson>(pc.people.map((x) => [x.id, x]));
  const own = pc.people.find((x) => x.id === personId);
  const nameOf = (profileId: string): string | null => names.get(profileId)?.name ?? null;
  const undated = t('reports.group.undated');
  const ownId = pc.people.find((x) => x.isYou)?.id ?? null;
  const canCheck = (profileId: string): boolean => mayAnswerFor(p.role === 'loading' ? null : p.role, profileId, ownId);

  const missing = leftOut ? (
    <div className="reports-some-missing" data-testid="reports-some-missing" role="status">
      <p>{p.online ? t('reports.someMissing') : t('reports.someMissingOffline')}</p>
      {p.online ? <button type="button" className="btn btn-outlined" data-testid="reports-some-missing-retry" onClick={tryAgain}>{t('common.tryAgain')}</button> : null}
      {retrying ? <p data-testid="reports-some-missing-loading">{t('reports.loading')}</p> : null}
    </div>
  ) : null;

  const emptyWords = everyone || !own || own.isYou ? t('reports.empty') : t('reports.emptyFor', { name: own.name });
  const nothing = pc.status === 'ready' && st.status === 'empty';
  const { onEmpty } = p;
  useEffect(() => { onEmpty?.(nothing); }, [onEmpty, nothing]);
  let body: ReactNode;
  if (pc.status === 'error') body = <PersonLoadState choice={p.choice} online={p.online} />;
  else if (pc.status === 'loading' || st.status === 'loading') body = <><p role="status" data-testid="reports-loading">{t('reports.loading')}</p>{p.look === 'standard' ? <LoadingRows list /> : null}</>;
  else if (st.status === 'empty') {
    body = (
      <>
        {missing ?? (p.look === 'standard' ? <Nothing words={emptyWords} testId="reports-empty" entry={p.emptyEntry} canAdd={p.role !== 'viewer' && p.role !== 'loading' && p.role !== null} addId="reports-empty-add" /> : <p data-testid="reports-empty">{emptyWords}</p>)}
        {p.role === 'viewer' ? <p className="note" data-testid="reports-empty-viewer">{t('reports.emptyViewer')}</p> : null}
      </>
    );
  } else if (st.status === 'error') {
    body = (
      <div role="alert" data-testid="reports-error">
        <p>{t('common.loadFailed')}</p>
        <button type="button" className="btn btn-primary" data-testid="reports-retry" onClick={() => void list.retry()}>{t('common.tryAgain')}</button>
      </div>
    );
  } else if (st.status === 'offline') {
    body = (
      <div role="status" data-testid="reports-offline">
        <p><strong>{t('family.needsConnection')}</strong></p>
        <button type="button" className="btn btn-primary" data-testid="reports-retry" onClick={() => void list.retry()}>{t('common.tryAgain')}</button>
      </div>
    );
  } else {
    const c = st.count;
    const countText = !c ? '' : c.kind === 'all' ? t('reports.countAll', { count: c.total }) : c.kind === 'one' ? t('reports.countOne', { year: yearWord(c.from ?? '', undated), count: c.older }) : t('reports.countRange', { from: yearWord(c.from ?? '', undated), to: yearWord(c.to ?? '', undated), count: c.older });
    const choose = (y: string) => { setSheet(false); void list.goToYear(y); };
    const current = st.groups[0]?.year ?? null;
    body = (
      <>
        {st.years.length >= 2 && !wide ? <button type="button" className={`btn ${p.look === 'standard' ? 'btn-text' : 'btn-outlined'} reports-go-year`} data-testid="reports-go-year" aria-haspopup="dialog" onClick={() => setSheet(true)}>{t('reports.goToYear')}</button> : null}
        {st.years.length >= 2 && wide ? (
          <nav aria-label={t('reports.goToYear')} data-testid="reports-years" className="reports-years">
            {st.years.map((y) => <a key={y} href={`#reports-year-${y}`} className="reports-year-link" data-testid={`reports-years-option-${y}`} onClick={(e) => { e.preventDefault(); void list.goToYear(y); }}>{yearWord(y, undated)}</a>)}
          </nav>
        ) : null}
        {missing}
        {leftOut && c?.kind === 'all' ? null : <p className="visually-hidden" role="status" aria-live="polite" data-testid="reports-count">{countText}</p>}
        {wide ? (
          <table className="reports-table" data-testid="reports-list">
            <thead>
              <tr>
                <th scope="col">{t('reports.table.date')}</th><th scope="col">{t('reports.table.type')}</th><th scope="col">{t('reports.table.lab')}</th>
                {everyone ? <th scope="col">{t('reports.table.person')}</th> : null}<th scope="col">{t('reports.table.status')}</th>
              </tr>
            </thead>
            {st.groups.map((g) => (
              <tbody key={g.year} data-testid={`reports-group-${g.year}`}>
                <tr className="reports-group-row"><th scope="colgroup" colSpan={everyone ? 5 : 4}><h2 className="reports-year" tabIndex={-1} id={`reports-year-${g.year}`} data-testid={`reports-year-${g.year}`}>{yearWord(g.year, undated)}</h2></th></tr>
                {g.docs.map((r) => <TableRow key={r.id} r={r} person={nameOf(r.profileId)} showPerson={everyone} canCheck={canCheck(r.profileId)} />)}
              </tbody>
            ))}
          </table>
        ) : (
          <ul className="reports-groups" data-testid="reports-list">
            {st.groups.map((g) => (
              <li key={g.year} className="reports-group" data-testid={`reports-group-${g.year}`}>
                <h2 className="reports-year" tabIndex={-1} id={`reports-year-${g.year}`} data-testid={`reports-year-${g.year}`}>{yearWord(g.year, undated)}</h2>
                <ul className="reports-rows">
                  {g.docs.map((r) => <Fragment key={r.id}><StackedRow r={r} person={nameOf(r.profileId)} showPerson={everyone} canCheck={canCheck(r.profileId)} /></Fragment>)}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {st.older === 'loading' ? <p role="status" data-testid="reports-older-loading">{t('reports.olderLoading')}</p> : null}
        {st.older === 'error' ? (
          <div role="alert" data-testid="reports-older-error">
            <p>{t('common.loadFailed')}</p>
            <button type="button" className="btn btn-primary" data-testid="reports-older-retry" onClick={() => void list.retry()}>{t('common.tryAgain')}</button>
          </div>
        ) : null}
        {st.older === 'offline' ? (
          <div role="status" data-testid="reports-older-offline">
            <p><strong>{t('family.needsConnection')}</strong></p>
            <button type="button" className="btn btn-primary" data-testid="reports-older-retry" onClick={() => void list.retry()}>{t('common.tryAgain')}</button>
          </div>
        ) : null}
        {st.hasMore && st.older === 'idle' ? <button type="button" className="btn btn-outlined reports-older" data-testid="reports-older" onClick={() => void list.showOlder()}>{c && c.kind !== 'all' ? t('reports.showOlderCount', { count: c.older }) : t('reports.showOlder')}</button> : null}
        {sheet ? <YearSheet years={st.years} current={current} onPick={choose} onClose={() => setSheet(false)} /> : null}
      </>
    );
  }
  return (
    <>
      {p.title}
      {body}
      {p.addReport}
    </>
  );
}

/** The Standard Reports tab (DF-1): the person button above the page, the title, the list. */
export function ReportsTab(p: Omit<ReportsContentProps, 'look' | 'title' | 'role' | 'emptyEntry' | 'onEmpty'> & { /** On a laptop (STORY-133): one top line, then the list on the page itself. */ laptop?: boolean }) {
  const { t } = useTranslation();
  const role = useFamilyRole(p.api, p.token, true);
  const pc = usePersonChoice(p.choice);
  const title = t('reports.title');
  const [empty, setEmpty] = useState(false);
  const none = useSteady(empty && !!p.addReport, () => true); // the button changes its place only while nothing is pressed (NAVIGATION rule 11)
  if (p.laptop) {
    return (
      <>
        <PageTop heading={<PageTitle testId="reports-title" className="look-top__title look-top__title--large">{title}</PageTitle>} actions={none ? undefined : p.addReport}><PersonBar choice={p.choice} tab="reports" everyone online={p.online} part="button" place="beside" /></PageTop>
        <main className="look-page look-reports" data-loaded-people={pc.status === 'ready' ? 'true' : undefined}>
          <PersonBar choice={p.choice} tab="reports" online={p.online} part="notices" />
          <ReportsContent {...p} addReport={undefined} emptyEntry={none ? p.addReport : undefined} onEmpty={setEmpty} role={role} look="standard" />
        </main>
      </>
    );
  }
  return (
    <>
      <header className="home-bar" data-loaded-people={pc.status === 'ready' ? 'true' : undefined}><PersonBar choice={p.choice} tab="reports" everyone online={p.online} /></header>
      <main className="page reports">
        <ReportsContent {...p} role={role} look="standard" title={<PageTitle testId="reports-title">{title}</PageTitle>} />
      </main>
    </>
  );
}
