import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TRENDS_FOREIGN_ROW_CODE, choosablePeople, createTrends, log, showPersonButton, type FamilyApi, type PersonChoiceController, type PointInfo, type PresetKey, trendsEmptyKind } from '@fhr/core';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';
import { Disclaimer } from '../look/Disclaimer.tsx';
import { LoadFailed } from '../look/Notice.tsx';
import { PageTop } from '../look/PageTop.tsx';
import { PersonBar, PersonLoadState } from '../person/PersonBar.tsx';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { chartApi, documentApi } from '../chart-api.ts';
import { SeeOnReport } from '../reports/SeeOnReport.tsx';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/access.ts';
import { keepsPlace } from '../look/keeps-place.ts';
import { LoadingRows } from '../look/LoadingRows.tsx';
import { FindTest, LaptopTrends } from './LaptopTrends.tsx';
import { reviewApi } from '../review/api.ts';
import { TestList, TrendsTab, type WaitingInfo } from './TrendsTab.tsx';
import { correctionsApi } from '../corrections/api.ts';
import { TrendScreen, type TrendPlan } from './TrendScreen.tsx';
import { useWidth } from './useSize.ts';
import { correctLabelOf } from './correct-label.ts';
import { usePointWords } from './words.ts';
import { clearTrendEntry, peekTrendEntry } from '../summary/trend-entry.ts';
import { scrollToPageTop } from '../page-top.ts';
import './trends.css';

export interface TrendsPageProps {
  look: 'standard' | 'calm';
  /** Standard on a laptop (STORY-133): every test at once, and one test with its results beside the chart. */
  laptop?: boolean;
  /** On a phone "Find a test" stands over the first group, not in the top line. */
  phone?: boolean;
  choice?: PersonChoiceController;
  token: () => Promise<string | null>;
  online: boolean;
  /** The "Add a report" entry of the host (S5-A6), for people who may add. */
  addReport?: ReactNode;
  /** Values waiting to be checked, per person, when the host knows (S5-A11); until then nothing is claimed about them. */
  waiting?: WaitingInfo;
  /** The family reads, for the role that decides who may check values (S5-A11). */
  family?: FamilyApi;
  emptyKind?: 'none' | 'read' | 'not_shown';
  /** Calm keeps the person button in its fixed top bar; Standard draws it here. */
  notices?: ReactNode;
  onSee?: (p: PointInfo) => void;
  /** The report reads for "See on report" (S5-B10); `family` serves when this is left out. */
  reportApi?: FamilyApi;
}

/** `from`: the test id of what was pressed to get here, to take the focus again on Back. */
type Nav = { k: 'tab' } | { k: 'all'; from?: string } | { k: 'trend'; plan: TrendPlan; from?: string };

/** The Trends tab and the trend screens (TR-1 to TR-4). The person is the one chosen with the person button (S5-B4); the values are read for that one person only, and the old person's values are gone before the new request starts. */
export function TrendsPage(p: TrendsPageProps) {
  const { t } = useTranslation();
  const calm = p.look === 'calm';
  const pc = useOptionalPersonChoice(p.choice);
  const [sizeRef, , win] = useWidth<HTMLDivElement>();
  const resolved = p.choice && pc?.status === 'ready' ? p.choice.resolve('trends') : null;
  const personId = resolved?.personId ?? null;
  // Calm brings its family reads as `reportApi`: the role that decides who may correct is read from either
  const family = p.family ?? p.reportApi;
  const role = useReviewAccess(family, p.token, !!family);
  const getToken = p.token;
  const store = useMemo(() => createTrends({
    read: async (pid) => {
      const tk = await getToken();
      return tk ? chartApi.chartValues(tk, pid, null) : { ok: false as const, status: 401, code: 'forbidden' as const, messageKey: 'chart.forbidden' };
    },
    onCode: (c) => { if (c === TRENDS_FOREIGN_ROW_CODE) log('trends_foreign_row'); else log('trends_load_failed'); },
  }), [getToken]);
  const st = useSyncExternalStore(store.subscribe, store.state, store.state);
  useEffect(() => {
    if (personId && p.online) void store.load(personId);
    else if (!personId) store.clear();
  }, [personId, store]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back online after a failed read: read again once.
  const rereadFailed = st.status === 'ready' && (st.reread === 'failed' || st.reread === 'offline');
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && personId && (st.status === 'error' || st.status === 'idle')) void store.load(personId);
    else if (returned && rereadFailed) void store.refresh();
  }, [p.online, personId, st.status, rereadFailed, store]);
  useEffect(() => () => store.clear(), [store]);

  // the page's own steps (Back and the browser's Back go one step up); nothing about them is in the address
  // opened from a Home card (S5-B8): the trend of that test is the first step, and Back leaves to Home
  const [fromHome] = useState(() => peekTrendEntry());
  useEffect(() => { const id = setTimeout(clearTrendEntry, 0); return () => clearTimeout(id); }, []);
  const first: Nav = fromHome ? { k: 'trend', plan: { kind: 'test', code: fromHome.code } } : { k: 'tab' };
  const [nav, setNav] = useState<Nav>(first);
  const stack = useRef<Nav[]>([first]);
  const opened = useRef(false); // a step forward, not yet placed
  const returnTo = useRef<string | null>(null); // what a step back returns to
  const go = useCallback((n: Nav) => {
    stack.current = [...stack.current.slice(0, stack.current.length), n];
    history.pushState({ fhrTrends: stack.current.length - 1 }, '');
    opened.current = true; // the push above has kept the list's own place, which the browser gives back on Back
    returnTo.current = null;
    setNav(n);
  }, []);
  // The steps are memory only, but the browser's history keeps their entries. After a reload, or on coming back to a step from another screen, the Trends tab is shown while history still stands on the step
  // (and on "See on report" or a value opened over it): go down to the tab's own entry, so that the next Back does something.
  const settled = useRef(false);
  useEffect(() => {
    if (settled.current) return;
    settled.current = true;
    const s = history.state as { fhrTrends?: number; fhrSee?: boolean; fhrValue?: boolean } | null;
    const over = (s?.fhrTrends ?? 0) + (s?.fhrSee ? 1 : 0) + (s?.fhrValue ? 1 : 0);
    if (over > 0) history.go(-over);
  }, []);
  useEffect(() => {
    const on = () => {
      const d = (history.state as { fhrTrends?: number } | null)?.fhrTrends ?? 0;
      // Forward to a step this page no longer knows: stay on the shown one.
      const unknown = d - (stack.current.length - 1);
      if (unknown > 0) { history.go(-unknown); return; }
      const left = stack.current[d + 1];
      returnTo.current = left && left.k !== 'tab' ? left.from ?? null : null;
      setNav(stack.current[d] ?? first); stack.current = stack.current.slice(0, d + 1);
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => { if (stack.current.length > 1 || fromHome) history.back(); else setNav({ k: 'tab' }); };
  const [query, setQuery] = useState('');
  // "See on report" (S5-B10): the page view lies over the chart; a host that brings its own way (`onSee`) keeps it.
  const reportApi = p.reportApi ?? p.family;
  // "Correct" on the page that lies over a test (STORY-133): that page closes first, then the sheet of the value opens, so the two never lie on each other
  const sheetRef = useRef<((valueId: string, from: string) => void) | null>(null);
  const correctNext = useRef<string | null>(null);
  const words = usePointWords();
  const [seen, setSeen] = useState<{ of: string; point: PointInfo } | null>(null);
  // only over the chart of the person whose paper it is: the person can change without a press
  const seeing = seen && seen.of === personId ? seen.point : null;
  const onSee = p.onSee ?? (reportApi && personId ? (point: PointInfo) => setSeen({ of: personId, point }) : undefined);
  // reports and waiting values of the family, counted once per read of a person's values (NAVIGATION 11.4): which of "no reports", "reports saved, nothing read" and "values waiting" an empty tab shows
  const [counts, setCounts] = useState<{ personId: string; reports: number; waiting: number; failed?: true } | null>(null);

  const readyFor = st.status === 'ready' ? st.personId : null;
  useEffect(() => {
    if (!readyFor) return;
    let live = true;
    void (async () => {
      const tk = await getToken();
      const w = tk ? await documentApi.waitingCount(tk, readyFor) : null;
      if (!live) return;
      setCounts(w && w.ok ? { personId: readyFor, reports: w.reports, waiting: w.waiting } : { personId: readyFor, reports: 0, waiting: 0, failed: true });
    })();
    return () => { live = false; };
  }, [readyFor, getToken]);
  const stale = st.status !== 'idle' && st.personId !== personId;
  const status: 'ready' | 'loading' | 'error' | 'offline' = !personId || stale || st.status === 'idle' || st.status === 'loading'
    ? (!p.online && (st.status === 'idle' || stale) && personId ? 'offline' : 'loading')
    : st.status === 'error' ? (st.code === 'offline' || !p.online ? 'offline' : 'error') : 'ready';
  const data = st.status === 'ready' && !stale ? st : null;
  // STORY-114: after a correction the lists wait for the new rows, and say so when those cannot be read; a chart does the same itself (TrendScreen)
  const listStatus = status !== 'ready' || !data?.reread ? status : data.reread === 'reading' || data.reread === 'again' ? 'loading' : data.reread === 'offline' || !p.online ? 'offline' : 'error';
  const mine = counts && !counts.failed && counts.personId === data?.personId ? counts : null;
  // an empty tab waits for the counts (so "No reports yet" is never shown while values wait)
  const empty = !!data && data.series.length === 0;
  const countsPending = empty && counts?.personId !== data.personId;
  // without the counts nobody knows whether there are reports: that read failed, and the page says so instead of "No reports yet"
  const countsFailed = empty && !countsPending && counts?.failed === true;
  const offline = listStatus === 'offline' || (countsFailed && !p.online);
  const people = pc?.status === 'ready' ? pc.people : [];
  const several = showPersonButton(people) && choosablePeople(people).length >= 2;
  const me = people.find((x) => x.id === personId);
  const person = several && me ? { name: me.name, isYou: me.isYou === true } : null;
  const retry = () => { if (personId) void store.load(personId); };
  // STORY-114: who may correct, and which values were corrected (ids only)
  const mayCorrect = !!data && role !== 'loading' && role !== null && mayAnswer(data.personId);
  const correctedFor = data?.personId ?? null;
  const loadCorrected = useCallback(async (): Promise<ReadonlySet<string> | null> => {
    const tk = correctedFor ? await getToken() : null;
    return tk && correctedFor ? correctionsApi.correctedIds(tk) : null;
  }, [correctedFor, getToken]);
  const loadTyped = useCallback(async (): Promise<ReadonlySet<string> | null> => {
    const tk = correctedFor ? await getToken() : null;
    return tk ? reviewApi.typedIds(tk).catch(() => null) : null;
  }, [correctedFor, getToken]);
  const wide = win >= 1280;
  // A new step opens at its top. Back gives the keyboard and the screen reader what was pressed; the list keeps its place, and a row that is gone leaves the focus on the title.
  useEffect(() => {
    if (opened.current) { opened.current = false; scrollToPageTop(); return; }
    if (!returnTo.current || nav.k === 'trend' || !data || listStatus !== 'ready') return;
    const pressed = document.querySelector<HTMLElement>(`[data-testid="${returnTo.current}"]`);
    returnTo.current = null;
    pressed?.focus({ preventScroll: true });
  }, [nav, data, listStatus]);

  const header = !calm && p.choice ? <header className="home-bar trends-bar"><PersonBar choice={p.choice} tab="trends" online={p.online} /></header> : null;
  const wrap = (content: ReactNode) => (p.laptop ? <main ref={sizeRef}>{content}</main> : calm
    ? <section className="calm-content trends" ref={sizeRef}>{p.notices}{content}</section>
    : <>{header}<main className="page trends" ref={sizeRef}>{content}</main></>);

  // over a list only: with nothing in it there is nothing to find
  const find = p.laptop && !p.phone && data && data.series.length > 0 && listStatus === 'ready' ? <FindTest query={query} onQuery={setQuery} phone={false} /> : undefined;
  const top = p.laptop ? <PageTop actions={find} heading={<PageTitle testId="trends-title" className="look-top__title look-top__title--large">{t('trends.title')}</PageTitle>}>{p.choice ? <PersonBar choice={p.choice} tab="trends" online={p.online} part="button" place="beside" /> : null}</PageTop> : null;
  const notices = p.laptop && p.choice ? <PersonBar choice={p.choice} tab="trends" online={p.online} part="notices" /> : null;
  if (p.laptop && p.choice && pc?.status === 'error') return wrap(<>{top}<div className="look-page"><PersonLoadState choice={p.choice} online={p.online} /></div></>);
  if (p.choice && pc?.status === 'error') {
    return wrap(<><PageTitle testId="trends-title">{t('trends.title')}</PageTitle><PersonLoadState choice={p.choice} online={p.online} /></>);
  }
  if (nav.k === 'trend' && data) {
    return wrap(<>
      <TrendScreen
        key={nav.plan.kind === 'test' ? nav.plan.code : nav.plan.key} plan={nav.plan} laptop={p.laptop} series={data.series} rows={data.rows} personId={data.personId} person={person} calm={calm}
        {...(p.laptop && p.choice && person ? { personButton: <PersonBar choice={p.choice} tab="trends" online={p.online} part="button" place="beside" nameId="trend-person" />, notices: <PersonBar choice={p.choice} tab="trends" online={p.online} part="notices" /> } : {})}
        online={p.online} wide={wide} onBack={back}
        personName={me?.name ?? ''} correct={mayCorrect ? { token: getToken } : undefined} loadCorrected={loadCorrected} loadTyped={loadTyped} onChanged={() => store.refresh()} reread={data.reread} read={async (markers) => { const tk = await getToken(); return tk ? chartApi.chartValues(tk, data.personId, markers) : { ok: false as const, status: 401, code: 'forbidden' as const, messageKey: 'chart.forbidden' }; }} loadDocs={async (ids) => { const tk = await getToken(); const r = tk ? await documentApi.documentInfo(tk, ids) : null; return r && r.ok ? r.docs : []; }} onSee={onSee} sheetRef={sheetRef}
        onOpenOwn={(code) => { const own: Nav = { k: 'trend', plan: { kind: 'test', code }, from: nav.from }; stack.current[stack.current.length - 1] = own; history.replaceState({ fhrTrends: stack.current.length - 1 }, ''); opened.current = true; setNav(own); }}
      />
      {seeing && reportApi && seeing.documentId ? <SeeOnReport documentId={seeing.documentId} pageNo={seeing.pageNo ?? 1} valueId={seeing.id} api={reportApi} token={getToken} online={p.online} look={calm ? 'calm' : 'standard'} onClose={() => { setSeen(null); const next = correctNext.current; correctNext.current = null; if (next) sheetRef.current?.(next, `[data-testid="trend-row-see-${CSS.escape(next)}"]`); }}
        {...(p.laptop && mayCorrect ? { correct: { label: correctLabelOf(t, words, seeing), onPress: () => { correctNext.current = seeing.id; history.back(); } } } : {})} /> : null}
    </>);
  }
  const list = (() => {
    if (listStatus === 'loading' || countsPending) return <><p ref={keepsPlace} role="status" data-testid="trends-loading">{t('trends.loading')}</p>{calm ? null : <LoadingRows list />}</>;
    if (listStatus === 'error' || listStatus === 'offline' || countsFailed) {
      return (
        <LoadFailed
          offline={offline} words={offline ? t('trends.offline') : undefined} live={offline ? null : 'alert'} wordsTestId={offline ? 'trends-offline' : 'trends-error'}
          retryTestId="trends-retry" onRetry={retry} calm="filled"
        />
      );
    }
    if (!data) return null;
    if (p.laptop && data.series.length > 0) return <>{p.phone ? <FindTest query={query} onQuery={setQuery} phone /> : null}<LaptopTrends series={data.series} rows={data.rows} query={query} waiting={p.waiting?.count ?? mine?.waiting ?? 0} onOpenTest={(code) => go({ k: 'trend', plan: { kind: 'test', code }, from: `trends-row-${code}` })} onOpenPreset={(key) => go({ k: 'trend', plan: { kind: 'preset', key }, from: `trends-preset-${key}` })} /></>;
    if (nav.k === 'all') return <TestList series={data.series} rows={data.rows} query="" calm onOpenTest={(code) => go({ k: 'trend', plan: { kind: 'test', code }, from: `trends-row-${code}` })} />;
    return (
      <TrendsTab
        calm={calm} series={data.series} rows={data.rows} query={query} onQuery={setQuery} waiting={p.waiting ?? (mine && mine.waiting > 0 ? { count: mine.waiting, by: null, canConfirm: role !== 'loading' && role !== null && mayAnswer(mine.personId), onCheck: () => openValuesToCheck(mine.personId) } : undefined)} emptyKind={p.emptyKind ?? (trendsEmptyKind(data.rows, mine?.reports ?? 0))} addReport={p.addReport} canAdd={role !== 'loading' && role !== null && role !== 'viewer'}
        onOpenTest={(code) => go({ k: 'trend', plan: { kind: 'test', code }, from: `trends-row-${code}` })} onOpenPreset={(key: PresetKey) => go({ k: 'trend', plan: { kind: 'preset', key }, from: `trends-preset-${key}` })} onMore={() => go({ k: 'all', from: 'trends-more' })}
      />
    );
  })();
  const allView = nav.k === 'all' && calm;
  if (p.laptop) return wrap(<>{top}<div className="look-page">{notices}{list}<Disclaimer /></div></>);
  return wrap(
    <>
      {allView ? <button type="button" className="btn btn-text btn-back" data-testid="trends-back" onClick={back}>{t('common.back')}</button> : null}
      <PageTitle key={allView ? 'all' : 'tab'} testId={allView ? 'trends-all-title' : 'trends-title'}>{allView ? t('trends.more') : t('trends.title')}</PageTitle>
      {list}
      {data && !(nav.k === 'trend') ? <DisclaimerFooter mode={calm ? 'calm' : 'standard'} /> : null}
    </>,
  );
}
