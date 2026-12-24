import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TRENDS_FOREIGN_ROW_CODE, choosablePeople, createTrends, log, showPersonButton, type FamilyApi, type PersonChoiceController, type PointInfo, type PresetKey, trendsEmptyKind } from '@fhr/core';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';
import { PersonBar, PersonLoadState } from '../person/PersonBar.tsx';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { chartApi, documentApi } from '../chart-api.ts';
import { SeeOnReport } from '../reports/SeeOnReport.tsx';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/access.ts';
import { TestList, TrendsTab, type WaitingInfo } from './TrendsTab.tsx';
import { correctionsApi } from '../corrections/api.ts';
import { TrendScreen, type TrendPlan } from './TrendScreen.tsx';
import { useWidth } from './useSize.ts';
import { clearTrendEntry, peekTrendEntry } from '../summary/trend-entry.ts';
import './trends.css';

export interface TrendsPageProps {
  look: 'standard' | 'calm';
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

type Nav = { k: 'tab' } | { k: 'all' } | { k: 'trend'; plan: TrendPlan };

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
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && personId && (st.status === 'error' || st.status === 'idle')) void store.load(personId);
  }, [p.online, personId, st.status, store]);
  useEffect(() => () => store.clear(), [store]);

  // the page's own steps (Back and the browser's Back go one step up); nothing about them is in the address
  // opened from a Home card (S5-B8): the trend of that test is the first step, and Back leaves to Home
  const [fromHome] = useState(() => peekTrendEntry());
  useEffect(() => { const id = setTimeout(clearTrendEntry, 0); return () => clearTimeout(id); }, []);
  const first: Nav = fromHome ? { k: 'trend', plan: { kind: 'test', code: fromHome.code } } : { k: 'tab' };
  const [nav, setNav] = useState<Nav>(first);
  const stack = useRef<Nav[]>([first]);
  const go = useCallback((n: Nav) => {
    stack.current = [...stack.current.slice(0, stack.current.length), n];
    history.pushState({ fhrTrends: stack.current.length - 1 }, '');
    setNav(n);
    // A new step opens at its top. The push above has kept the list's own place, which the browser gives back on Back.
    window.scrollTo?.(0, 0);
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
      setNav(stack.current[d] ?? first); stack.current = stack.current.slice(0, d + 1);
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => { if (stack.current.length > 1 || fromHome) history.back(); else setNav({ k: 'tab' }); };
  const [query, setQuery] = useState('');
  // "See on report" (S5-B10): the page view lies over the chart; a host that brings its own way (`onSee`) keeps it.
  const reportApi = p.reportApi ?? p.family;
  const [seeing, setSeeing] = useState<PointInfo | null>(null);
  const onSee = p.onSee ?? (reportApi ? setSeeing : undefined);
  // reports and waiting values of the family, counted once per read of a person's values (NAVIGATION 11.4): which of "no reports", "reports saved, nothing read" and "values waiting" an empty tab shows
  const [counts, setCounts] = useState<{ personId: string; reports: number; waiting: number } | 'failed' | null>(null);

  const readyFor = st.status === 'ready' ? st.personId : null;
  useEffect(() => {
    if (!readyFor) return;
    let live = true;
    void (async () => {
      const tk = await getToken();
      const w = tk ? await documentApi.waitingCount(tk, readyFor) : null;
      if (!live) return;
      setCounts(w && w.ok ? { personId: readyFor, reports: w.reports, waiting: w.waiting } : 'failed');
    })();
    return () => { live = false; };
  }, [readyFor, getToken]);
  const stale = st.status !== 'idle' && st.personId !== personId;
  const status: 'ready' | 'loading' | 'error' | 'offline' = !personId || stale || st.status === 'idle' || st.status === 'loading'
    ? (!p.online && (st.status === 'idle' || stale) && personId ? 'offline' : 'loading')
    : st.status === 'error' ? (st.code === 'offline' || !p.online ? 'offline' : 'error') : 'ready';
  const data = st.status === 'ready' && !stale ? st : null;
  const mine = counts && counts !== 'failed' && counts.personId === data?.personId ? counts : null;
  // an empty tab waits for the counts (so "No reports yet" is never shown while values wait)
  const countsPending = !!data && data.series.length === 0 && counts === null || (!!data && data.series.length === 0 && counts !== 'failed' && counts !== null && counts.personId !== data.personId);
  const people = pc?.status === 'ready' ? pc.people : [];
  const several = showPersonButton(people) && choosablePeople(people).length >= 2;
  const me = people.find((x) => x.id === personId);
  const person = several && me ? { name: me.name, isYou: me.isYou === true } : null;
  const retry = () => { if (personId) void store.load(personId); };
  // STORY-114: who may correct, and which values were corrected (ids only)
  const mayCorrect = !!data && role !== 'loading' && role !== null && mayAnswer(data.personId);
  const correctedFor = data?.personId ?? null;
  const loadCorrected = useCallback(async (): Promise<ReadonlySet<string>> => {
    const tk = correctedFor ? await getToken() : null;
    return tk && correctedFor ? correctionsApi.correctedIds(tk) : new Set<string>();
  }, [correctedFor, getToken]);
  const wide = win >= 1280;

  const header = !calm && p.choice ? <header className="home-bar trends-bar"><PersonBar choice={p.choice} tab="trends" online={p.online} /></header> : null;
  const wrap = (content: ReactNode) => (calm
    ? <section className="calm-content trends" ref={sizeRef}>{p.notices}{content}</section>
    : <>{header}<main className="page trends" ref={sizeRef}>{content}</main></>);

  if (p.choice && pc?.status === 'error') {
    return wrap(<><PageTitle testId="trends-title">{t('trends.title')}</PageTitle><PersonLoadState choice={p.choice} online={p.online} /></>);
  }
  if (nav.k === 'trend' && data) {
    return wrap(<>
      <TrendScreen
        key={nav.plan.kind === 'test' ? nav.plan.code : nav.plan.key} plan={nav.plan} series={data.series} rows={data.rows} personId={data.personId} person={person} calm={calm}
        online={p.online} wide={wide} onBack={back}
        personName={me?.name ?? ''} correct={mayCorrect ? { token: getToken } : undefined} loadCorrected={loadCorrected} onChanged={() => void store.refresh()} read={async (markers) => { const tk = await getToken(); return tk ? chartApi.chartValues(tk, data.personId, markers) : { ok: false as const, status: 401, code: 'forbidden' as const, messageKey: 'chart.forbidden' }; }} loadDocs={async (ids) => { const tk = await getToken(); const r = tk ? await documentApi.documentInfo(tk, ids) : null; return r && r.ok ? r.docs : []; }} onSee={onSee}
        onOpenOwn={(code) => { stack.current[stack.current.length - 1] = { k: 'trend', plan: { kind: 'test', code } }; history.replaceState({ fhrTrends: stack.current.length - 1 }, ''); setNav({ k: 'trend', plan: { kind: 'test', code } }); window.scrollTo?.(0, 0); }}
      />
      {seeing && reportApi && seeing.documentId ? <SeeOnReport documentId={seeing.documentId} pageNo={seeing.pageNo ?? 1} valueId={seeing.id} api={reportApi} token={getToken} online={p.online} look={calm ? 'calm' : 'standard'} onClose={() => setSeeing(null)} /> : null}
    </>);
  }
  const list = (() => {
    if (status === 'loading' || countsPending) return <p role="status" data-testid="trends-loading">{t('trends.loading')}</p>;
    if (status === 'error' || status === 'offline') {
      return (
        <div>
          <p data-testid={status === 'offline' ? 'trends-offline' : 'trends-error'} role={status === 'offline' ? undefined : 'alert'}>{status === 'offline' ? t('trends.offline') : t('common.loadFailed')}</p>
          <button type="button" className="btn btn-primary" data-testid="trends-retry" onClick={retry}>{t('common.tryAgain')}</button>
        </div>
      );
    }
    if (!data) return null;
    if (nav.k === 'all') return <TestList series={data.series} rows={data.rows} query="" calm onOpenTest={(code) => go({ k: 'trend', plan: { kind: 'test', code } })} />;
    return (
      <TrendsTab
        calm={calm} series={data.series} rows={data.rows} query={query} onQuery={setQuery} waiting={p.waiting ?? (mine && mine.waiting > 0 ? { count: mine.waiting, by: null, canConfirm: role !== 'loading' && role !== null && mayAnswer(mine.personId), onCheck: () => openValuesToCheck(mine.personId) } : undefined)} emptyKind={p.emptyKind ?? (trendsEmptyKind(data.rows, mine?.reports ?? 0))} addReport={p.addReport}
        onOpenTest={(code) => go({ k: 'trend', plan: { kind: 'test', code } })} onOpenPreset={(key: PresetKey) => go({ k: 'trend', plan: { kind: 'preset', key } })} onMore={() => go({ k: 'all' })}
      />
    );
  })();
  const allView = nav.k === 'all' && calm;
  return wrap(
    <>
      {allView ? <button type="button" className="btn btn-outlined btn-back" data-testid="trends-back" onClick={back}>{t('common.back')}</button> : null}
      <PageTitle key={allView ? 'all' : 'tab'} testId={allView ? 'trends-all-title' : 'trends-title'}>{allView ? t('trends.more') : t('trends.title')}</PageTitle>
      {list}
      {data && !(nav.k === 'trend') ? <DisclaimerFooter mode={calm ? 'calm' : 'standard'} /> : null}
    </>,
  );
}
