import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { clearTrendEntry, peekTrendEntry } from '../summary/trend-entry.ts';
import { BackHandler, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { TRENDS_FOREIGN_ROW_CODE, choosablePeople, createTrends, log, showPersonButton, type FamilyApi, type PersonChoiceController, type PointInfo, type PresetKey, trendsEmptyKind } from '@fhr/core';
import { space, typeCalmClose } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PersonBar, PersonLoadState } from '../person/PersonBar.tsx';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { BackButton, Body, Button, Title, useColors } from '../kit.tsx';
import { useLook, useSide } from '../look.ts';
import { chartApi, documentApi } from './chart-api.ts';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/access.ts';
import { useCorrectedIds } from '../corrections/useCorrected.ts';
import { useTypedIds } from '../corrections/useTyped.ts';
import { TestList, TrendsTab, type TrendsAddReport, type WaitingInfo } from './TrendsTab.tsx';
import { TrendScreen, type TrendPlan } from './TrendScreen.tsx';
import { SeeOnReport } from '../reports/SeeOnReport.tsx';
import { useTrendsScroll } from './scroll.ts';
import { asText, useRegular } from '../regular-sizes.tsx';
import { LoadingRows, LoadState } from '../LoadState.tsx';

export interface TrendsPageProps {
  look: 'standard' | 'calm';
  choice?: PersonChoiceController;
  token: () => Promise<string | null>;
  online: boolean;
  /** The "Add a report" entry of the host, for people who may add. */
  addReport?: TrendsAddReport;
  waiting?: WaitingInfo;
  /** The family reads, for the role that decides who may check values (S5-A11). */
  family?: FamilyApi;
  emptyKind?: 'none' | 'read' | 'not_shown';
  /** Calm keeps the person button in its fixed top bar; Standard draws it here. */
  notices?: ReactNode;
  onSee?: (p: PointInfo) => void;
  /** What "See on report" reads the report with (S5-B10); Standard passes `family`, which serves the same. */
  reportApi?: FamilyApi;
  /** Leaves Trends for Home; used when the trend was opened from a Home card (S5-B8) and Back is pressed on it. */
  onLeave?: () => void;
  /** Opens the Reports tab, for values that no chart can show. */
  onOpenReports?: () => void;
}

/** `from`: the testID of the element that was pressed to get here, to return to on Back. */
type Nav = { k: 'tab' } | { k: 'all'; from?: string } | { k: 'trend'; plan: TrendPlan; from?: string };

/** The Trends tab and the trend screens (TR-1 to TR-4) on Android. The person is the one chosen with the person button (S5-B4); the values are read for that one person only, and the old person's values are gone before the new request starts. */
export function TrendsPage(p: TrendsPageProps) {
  const { t } = useTranslation();
  const c = useColors();
  const calm = p.look === 'calm';
  const reg = useRegular(calm);
  const look = useLook() && !calm;
  const side = useSide();
  const pc = useOptionalPersonChoice(p.choice);
  const resolved = p.choice && pc?.status === 'ready' ? p.choice.resolve('trends') : null;
  const personId = resolved?.personId ?? null;
  const role = useReviewAccess(p.family, p.token, !!p.family);
  // STORY-114: who may correct is who may check (the database's rule); a refused save takes the buttons away until the screen is opened again
  const [refusedFor, setRefusedFor] = useState<string | null>(null);
  const corrected = useCorrectedIds(personId, p.token, p.online);
  const typed = useTypedIds(personId, p.token, p.online);
  const getToken = p.token;
  const store = useMemo(() => createTrends({
    read: async (pid) => {
      const tk = await getToken();
      return tk ? chartApi.chartValues(tk, pid, null) : { ok: false as const, status: 401, code: 'forbidden' as const, messageKey: 'chart.forbidden' };
    },
    onCode: (code) => { if (code === TRENDS_FOREIGN_ROW_CODE) log('trends_foreign_row'); else log('trends_load_failed'); },
  }), [getToken]);
  const st = useSyncExternalStore(store.subscribe, store.state, store.state);
  useEffect(() => {
    if (personId && p.online) void store.load(personId);
    else if (!personId) store.clear();
  }, [personId, store]); // eslint-disable-line react-hooks/exhaustive-deps
  const rereadFailed = st.status === 'ready' && (st.reread === 'failed' || st.reread === 'offline');
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && personId && (st.status === 'error' || st.status === 'idle')) void store.load(personId);
    else if (returned && rereadFailed) void store.refresh();
  }, [p.online, personId, st.status, rereadFailed, store]);
  useEffect(() => () => store.clear(), [store]);

  // opened from a Home card (S5-B8): the trend of that test is the first step, and Back leaves to Home
  const [fromHome] = useState(() => peekTrendEntry());
  useEffect(() => { const id = setTimeout(clearTrendEntry, 0); return () => clearTimeout(id); }, []);
  const [stack, setStack] = useState<Nav[]>([fromHome ? { k: 'trend', plan: { kind: 'test', code: fromHome.code } } : { k: 'tab' }]);
  const nav = stack[stack.length - 1]!;
  const [lost, setLost] = useState(0); // above 0: the title takes TalkBack focus, as what was pressed is gone
  const scroll = useTrendsScroll(`${stack.length}:${nav.k}:${nav.k !== 'trend' ? '' : nav.plan.kind === 'test' ? nav.plan.code : nav.plan.key}`, !!fromHome, () => setLost((n) => n + 1));
  const go = (n: Nav) => { setLost(0); scroll.opened(); setStack((s) => [...s, n]); };
  const back = () => {
    if (stack.length === 1 && fromHome && p.onLeave) { p.onLeave(); return; }
    if (stack.length === 1) return;
    scroll.closed(nav.k === 'tab' ? undefined : nav.from);
    setStack((s) => s.slice(0, -1));
  };
  const [query, setQuery] = useState('');
  // "See on report" (S5-B10): the page view lies over the chart and its details; a host that brings its own way (`onSee`) keeps it.
  const reportApi = p.reportApi ?? p.family;
  const [seen, setSeen] = useState<{ of: string; point: PointInfo } | null>(null);
  // only over the chart of the person whose paper it is: the person can change without a press
  const seeing = seen && seen.of === personId ? seen.point : null;
  const [returnTo, setReturnTo] = useState<unknown>(null); // the pressed "See on report"
  const onSee = p.onSee ?? (reportApi && personId ? (point: PointInfo, node?: unknown) => { setReturnTo(() => node); setSeen({ of: personId, point }); } : undefined);
  // reports and waiting values of the family, counted once per read of a person's values (NAVIGATION 11.4): which of "no reports", "reports saved, nothing read" and "values waiting" an empty tab shows
  const [counts, setCounts] = useState<{ personId: string; reports: number; waiting: number } | 'failed' | null>(null);
  // system Back goes one step up inside Trends before it leaves the tab
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (stack.length > 1) { back(); return true; } return false; });
    return () => sub.remove();
  }, [stack.length]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // STORY-114: after a correction the lists wait for the new rows, and say so when those cannot be read; a chart does the same itself (TrendScreen)
  const listStatus = status !== 'ready' || !data?.reread ? status : data.reread === 'reading' || data.reread === 'again' ? 'loading' : data.reread === 'offline' || !p.online ? 'offline' : 'error';
  const mine = counts && counts !== 'failed' && counts.personId === data?.personId ? counts : null;
  // an empty tab waits for the counts (so "No reports yet" is never shown while values wait)
  const countsPending = !!data && data.series.length === 0 && counts === null || (!!data && data.series.length === 0 && counts !== 'failed' && counts !== null && counts.personId !== data.personId);
  const people = pc?.status === 'ready' ? pc.people : [];
  const several = showPersonButton(people) && choosablePeople(people).length >= 2;
  const me = people.find((x) => x.id === personId);
  const person = several && me ? { name: me.name, isYou: me.isYou === true } : null;
  const retry = () => { if (personId) void store.load(personId); };
  const body = { color: c.onSurface, ...asText((calm ? typeCalmClose : reg.close).body), marginBottom: space[3] } as const;

  const personBar = !calm && p.choice ? <PersonBar choice={p.choice} tab="trends" online={p.online} /> : null;
  const wrap = (content: ReactNode) => {
    const inner = (
      <>
        {look ? null : personBar}
        {p.notices}
        {content}
      </>
    );
    // the same element at every text size (see CalmShell), so an open chart and a correction being typed are kept: in the shell's scroll area it is as high as its content and does not scroll
    return (
      <ScrollView
        ref={scroll.own} onLayout={scroll.inShell ? scroll.onPageLayout : scroll.onViewLayout} testID="trends-scroll" scrollEnabled={!scroll.inShell} keyboardShouldPersistTaps="handled"
        style={scroll.inShell ? { flexShrink: 0 } : undefined} contentContainerStyle={{ padding: space[4], paddingTop: look ? space[2] : space[4], paddingHorizontal: side, flexGrow: 1 }}
      >{inner}</ScrollView>
    );
  };

  if (p.choice && pc?.status === 'error') return wrap(<><Title root named={!!personBar} testID="trends-title">{t('trends.title')}</Title>{look ? personBar : null}<PersonLoadState choice={p.choice} online={p.online} calm={calm} /></>);
  if (nav.k === 'trend' && data) {
    return wrap(
      <>
      {look && p.choice ? <PersonBar choice={p.choice} tab="trends" online={p.online} part="notices" /> : null}
      <TrendScreen
        key={nav.plan.kind === 'test' ? nav.plan.code : nav.plan.key} plan={nav.plan} series={data.series} rows={data.rows} personId={data.personId} person={person} calm={calm} whose={look && person && p.choice ? <PersonBar choice={p.choice} tab="trends" online={p.online} part="button" /> : undefined}
        online={p.online} onBack={back} onSee={onSee} reread={data.reread} onReread={() => void store.refresh()} typed={typed}
        correct={{ may: role !== 'loading' && role !== null && mayAnswer(data.personId) && refusedFor !== data.personId, corrected: corrected.ids, reload: corrected.load, token: getToken, personName: me?.name ?? '', onSaved: (valueId) => { void store.refresh().then(() => corrected.saved(valueId)); }, onRefused: () => setRefusedFor(data.personId) }}
        read={async (markers) => { const tk = await getToken(); return tk ? chartApi.chartValues(tk, data.personId, markers) : { ok: false as const, status: 401, code: 'forbidden' as const, messageKey: 'chart.forbidden' }; }} loadDocs={async (ids) => { const tk = await getToken(); const r = tk ? await documentApi.documentInfo(tk, ids) : null; return r && r.ok ? r.docs : []; }}
        onOpenOwn={(code) => { scroll.opened(); setStack((s) => [...s.slice(0, -1), { k: 'trend', plan: { kind: 'test', code }, from: nav.from }]); }}
      />
      {seeing && reportApi && seeing.documentId ? <SeeOnReport documentId={seeing.documentId} pageNo={seeing.pageNo ?? 1} valueId={seeing.id} api={reportApi} token={getToken} online={p.online} onClose={() => setSeen(null)} returnTo={returnTo} /> : null}
      </>,
    );
  }
  const list = (() => {
    if (listStatus === 'loading' || countsPending) return <LoadingRows on={look} testID="trends-loading" words={t('trends.loading')}><Body testID="trends-loading" live>{t('trends.loading')}</Body></LoadingRows>;
    if (listStatus === 'error' || listStatus === 'offline') {
      return (
        <LoadState on={look} offline={listStatus === 'offline'} noticeAbove={!p.online} testID={look && listStatus === 'offline' && !p.online ? 'trends-offline' : undefined} wordsTestID={listStatus === 'offline' ? 'trends-offline' : 'trends-error'} retryTestID="trends-retry" onRetry={retry}>
          <Text testID={listStatus === 'offline' ? 'trends-offline' : 'trends-error'} accessibilityRole={listStatus === 'offline' ? undefined : 'alert'} style={body}>{listStatus === 'offline' ? t('trends.offline') : t('common.loadFailed')}</Text>
          <Button kind="primary" label={t('common.tryAgain')} testID="trends-retry" onPress={retry} />
        </LoadState>
      );
    }
    if (!data) return null;
    if (nav.k === 'all') return <TestList series={data.series} rows={data.rows} query="" calm rowRef={scroll.rowRef} onOpenTest={(code) => go({ k: 'trend', plan: { kind: 'test', code }, from: `trends-row-${code}` })} />;
    return (
      <TrendsTab
        calm={calm} series={data.series} rows={data.rows} query={query} onQuery={setQuery} waiting={p.waiting ?? (mine && mine.waiting > 0 ? { count: mine.waiting, by: null, canConfirm: role !== 'loading' && role !== null && mayAnswer(mine.personId), onCheck: () => openValuesToCheck(mine.personId) } : undefined)} emptyKind={p.emptyKind ?? (trendsEmptyKind(data.rows, mine?.reports ?? 0))} addReport={p.addReport}
        rowRef={scroll.rowRef} onOpenReports={p.onOpenReports}
        onOpenTest={(code) => go({ k: 'trend', plan: { kind: 'test', code }, from: `trends-row-${code}` })} onOpenPreset={(key: PresetKey) => go({ k: 'trend', plan: { kind: 'preset', key }, from: `trends-preset-${key}` })} onMore={() => go({ k: 'all', from: 'trends-more' })}
      />
    );
  })();
  const allView = nav.k === 'all' && calm;
  return wrap(
    <>
      {allView ? <BackButton testID="trends-back" onPress={back} /> : null}
      <Title root named={!!personBar} testID={allView ? 'trends-all-title' : 'trends-title'} focusKey={lost}>{allView ? t('trends.more') : t('trends.title')}</Title>
      {/* the look: the name under the title; on a test's own page it stands beside Back */}
      {look ? personBar : null}
      <View key={`${nav.k}:${!!data && listStatus === 'ready'}`} onLayout={data && listStatus === 'ready' ? scroll.onListLayout : undefined}>{list}</View>
      {data ? <DisclaimerFooter mode={calm ? 'calm' : 'standard'} /> : null}
    </>,
  );
}
