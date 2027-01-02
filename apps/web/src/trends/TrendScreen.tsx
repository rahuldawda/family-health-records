import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { keepSign, PRESETS, addSeries, findSeries, log, seriesName, buildSeries, chartOfTest, chartsOfPreset, dayMonthYear, rowsById, selectBand, seriesInfo, spokenSigned, testGroups, unitWords, unreadWords, isSigned, resultsOf, type Chart, type ChartReadResult, type ChartRow, type DocumentInfo, type PointInfo, type PresetKey, type Reread, type Series } from '@fhr/core';
import { space } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';
import { Disclaimer } from '../look/Disclaimer.tsx';
import { Icon } from '../look/Icon.tsx';
import { PageTop } from '../look/PageTop.tsx';
import { reportPath } from '../reports/ReportRow.tsx';
import { rememberValueFocus } from '../reports/visit.ts';
import { navigate } from '../router.ts';
import { ValueSheet } from '../corrections/ValueSheet.tsx';
import { useCorrectedMarks } from '../corrections/useCorrectedMarks.ts';
import { useValueSheet } from '../corrections/useValueSheet.ts';
import { usePointWords } from './words.ts';
import { AddTest } from './AddTest.tsx';
import { LaptopTest } from './LaptopTest.tsx';
import { PointDetails, type DetailCard } from './PointDetails.tsx';
import { TrendChart } from './TrendChart.tsx';
import { LoadFailed } from '../look/Notice.tsx';
import { correctLabelOf } from './correct-label.ts';
import { presetLabel } from './labels.ts';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { Spoken } from '../Spoken.tsx';
import { wholeUnits } from '../Units.tsx';
import { useWidth } from './useSize.ts';

export type TrendPlan = { kind: 'test'; code: string } | { kind: 'preset'; key: PresetKey };

export interface TrendScreenProps {
  plan: TrendPlan;
  /** Standard on a laptop (STORY-133): one test has its results beside its chart; "Add a test" and the presets keep the chart of several tests. */
  laptop?: boolean | undefined;
  /** Every test of the person with results (from the tab): what "Add a test" offers. */
  series: Series[]; rows: ChartRow[]; personId: string;
  /** One read of the values of these tests for this person (`rpc/chart_values` by POST). */
  read: (markers: string[]) => Promise<ChartReadResult>;
  /** "For Ravi" (own person: "For Asha (you)"); null with one person. The summary line starts with the name only then. */
  person: { name: string; isYou: boolean } | null;
  /** The person's name, also when there is only one (the sheet of a value names them). */
  personName: string;
  calm: boolean; online: boolean; wide: boolean;
  /** Values that wait to be checked, for this test or preset; the S5-A11 flow supplies the button. */
  waiting?: { count: number; canConfirm: boolean; onCheck?: () => void };
  onBack: () => void; onOpenOwn: (code: string) => void;
  /** Reads the lab and date of the reports behind the values (point details); returns nothing when it cannot. */
  loadDocs?: (documentIds: string[]) => Promise<DocumentInfo[]>;
  /** STORY-133: the name of the person as the button that changes them, and what that has to say. */
  personButton?: ReactNode; notices?: ReactNode;
  /** STORY-133: opens the sheet of one value from the page that lay over this one. */
  sheetRef?: RefObject<((valueId: string, from: string) => void) | null>;
  /** Opens the report page at the value (S5-B10 supplies it). */
  onSee?: (p: PointInfo) => void;
  /** STORY-114: present for a person who may correct this person's values. */
  correct?: { token: () => Promise<string | null> };
  /** STORY-114: the ids of values that were corrected, for the "Corrected" mark; null when they could not be read. */
  loadCorrected?: () => Promise<ReadonlySet<string> | null>;
  /** STORY-127: the ids of values that were typed in by hand; null when they could not be read. */
  loadTyped?: () => Promise<ReadonlySet<string> | null>;
  /** STORY-114: a value was corrected: whatever else shows this person's values reads them again. It ends when the new values are there, or cannot be read. */
  onChanged?: () => Promise<void> | void;
  /** A value was corrected and the new values are being read, or could not be. */
  reread?: Reread | undefined;
}

type Loaded = { k: 'loading' } | { k: 'error' } | { k: 'offline' } | { k: 'ready'; series: Series[]; rows: ChartRow[] };

const TITLE = '[data-testid="trend-title"]';

/** TR-2 (and TR-3 and TR-4 from it): the chart of one test or one preset, read for this person only; the footer is last. A failed or offline read says so and offers "Try again"; a drawn chart stays. */
export function TrendScreen(p: TrendScreenProps) {
  const { t } = useTranslation();
  const [data, setData] = useState<Loaded>({ k: 'loading' });
  const markers = useMemo(() => (p.plan.kind === 'preset' ? PRESETS[p.plan.key].filter((c) => p.series.some((s) => s.markerCode === c)) : [p.plan.code]), [p.plan, p.series]);
  const { read, personId, online } = p;
  const { ids: corrected, load: reloadMarks, saved: markSaved } = useCorrectedMarks(p.loadCorrected, online);
  const { ids: typed } = useCorrectedMarks(p.loadTyped, online);
  const run = useCallback(async () => {
    setData({ k: 'loading' });
    const r = await read(markers);
    if (!r.ok) { setData({ k: r.code === 'offline' || !online ? 'offline' : 'error' }); return; }
    const own = r.rows.filter((x) => x.profile_id === personId);
    if (own.length !== r.rows.length) log('trends_foreign_row');
    setData({ k: 'ready', series: buildSeries(own), rows: own });
  }, [read, markers, personId, online]);
  useEffect(() => { void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  // the sheet of one value: it lives here, so reading the values again does not close it; when what opened it is not on the screen, focus goes to the chart's title
  const { sheet, open: openSheet, close: closeSheet, onSaving } = useValueSheet(TITLE);
  const { sheetRef } = p;
  useEffect(() => { if (!sheetRef) return undefined; sheetRef.current = openSheet; return () => { sheetRef.current = null; }; }, [sheetRef, openSheet]);
  const [refused, setRefused] = useState(false);
  // after a correction the page reads every value of the person again, for its lists and for this chart. Until the new number is there the old one is not shown as a result; the charts stay mounted, so the list view,
  // an added test and the chosen band are as they were. Behind the open sheet nothing moves.
  // the page's values are newer than this chart's own only when they were read again while it was open; a chart opened later has read the newest itself
  const [atOpen] = useState(p.series);
  const changed = p.series !== atOpen;
  const now = changed ? { series: p.series, rows: p.rows } : data.k === 'ready' ? data : null;
  const failed = p.reread === 'failed' || p.reread === 'offline';
  const hidden = failed || p.reread === 'again' || (p.reread === 'reading' && !sheet);
  const noLine = p.reread === 'offline' || !online;
  // the mark comes with the new number, never before it
  const saved = useCallback((valueId: string) => { void Promise.resolve(p.onChanged?.()).then(() => markSaved(valueId)); }, [markSaved, p.onChanged]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = () => { document.querySelector<HTMLElement>(TITLE)?.focus(); void p.onChanged?.(); }; // the button goes: focus to the title first
  const title = p.plan.kind === 'preset' ? presetLabel(t, p.plan.key) : seriesName(findSeries(now?.series ?? p.series, p.plan.code) ?? { markerCode: p.plan.code });
  const personLine = p.person ? (p.person.isYou ? t('trends.personYou', { name: p.person.name }) : t('trends.person', { name: p.person.name })) : null;
  const [several, setSeveral] = useState(p.plan.kind === 'preset');
  const one = p.laptop && !several && now && p.plan.kind === 'test' ? now.series.find((s) => s.markerCode === (p.plan as { code: string }).code) : undefined;
  // the lab of each result's report, for its row: read once for the reports of this test
  const [labs, setLabs] = useState<ReadonlyMap<string, string> | null>(null);
  const { loadDocs } = p;
  const wanted = one ? [...new Set(resultsOf(one).map((r) => (r.sourceDeleted ? null : now!.rows.find((x) => x.id === r.id)?.document_id)).filter((x): x is string => !!x))].sort().join(' ') : '';
  useEffect(() => {
    if (wanted === '' || !loadDocs) return undefined;
    let live = true;
    void loadDocs(wanted.split(' ')).catch(() => []).then((list) => { if (live) setLabs(new Map(list.flatMap((d) => (d.lab ? [[d.id, d.lab] as const] : [])))); });
    return () => { live = false; };
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  const more = p.series.length > 1 && one && one.points.length > 0 ? <button type="button" className="look-button look-button--text" data-testid="trend-add" aria-disabled={!online || undefined} onClick={() => { if (online) setSeveral(true); }}><Icon name="plus" />{t('trends.chart.add')}</button> : null;
  // on a phone the page of the report lies over this one, with the row framed; a laptop has the paper beside the values, where the value can be corrected too
  const openReport = (documentId: string, valueId: string) => {
    const info = document.documentElement.hasAttribute('data-phone') && one ? seriesInfo(one, rowsById(now!.rows)).get(valueId) : undefined;
    if (info && p.onSee) { p.onSee(info); return; }
    rememberValueFocus(`report-value-see-${valueId}`); navigate(reportPath(documentId));
  };
  return (
    <div className={p.laptop ? undefined : 'trend-screen'}>
      {p.laptop ? <PageTop heading={<PageTitle testId="trend-title" docTitle={t('trends.title')} className="look-top__title">{title}</PageTitle>} onBack={p.onBack} backTestId="trend-back" actions={more}>{p.personButton ?? (p.person ? <span className="look-top__note" data-testid="trend-person">{p.person.name}</span> : null)}</PageTop> : null}
      <div className={p.laptop ? 'look-page' : 'no-box'}>
      {p.notices}
      {p.laptop ? null : <><button type="button" className={p.calm ? 'btn btn-text btn-back trend-back' : 'btn btn-outlined btn-back trend-back'} data-testid="trend-back" onClick={p.onBack}>{t('common.back')}</button>
      <PageTitle testId="trend-title" docTitle={t('trends.title')}>{title}</PageTitle>
      {personLine ? <p className="note" data-testid="trend-person">{personLine}</p> : null}</>}
      {(data.k === 'loading' && !now) || (hidden && !failed) ? <p role="status" data-testid="trend-loading">{t('trends.loading')}</p> : null}
      {!now && (data.k === 'error' || data.k === 'offline') ? (
        <LoadFailed
          offline={data.k === 'offline'} words={data.k === 'offline' ? t('trends.offline') : undefined} live={data.k === 'offline' ? null : 'alert'} wordsTestId={data.k === 'offline' ? 'trend-offline' : 'trend-error'}
          retryTestId="trend-retry" onRetry={() => { reloadMarks(); void run(); }} calm="filled"
        />
      ) : null}
      {failed ? (
        <LoadFailed offline={noLine} words={noLine ? t('trends.offline') : undefined} live="alert" wordsTestId={noLine ? 'trend-offline' : 'trend-error'} retryTestId="trend-retry" onRetry={again} calm="filled" />
      ) : null}
      {one && now ? <div hidden={hidden} className="look-page__fill"><LaptopTest name={title} series={one} rows={now.rows} corrected={corrected} typed={typed} labs={labs} onOpenReport={openReport} /></div> : null}
      {now && !one ? <div hidden={hidden} className={p.laptop ? 'trend-screen' : undefined}><TrendCharts {...p} adding={p.laptop === true && p.plan.kind === 'test'} title={title} markers={markers} fresh={now.series} freshRows={now.rows} corrected={corrected} typed={typed} onCorrect={p.correct && !refused ? openSheet : undefined} /></div> : null}
      {sheet && p.correct ? <ValueSheet valueId={sheet.valueId} token={p.correct.token} personName={p.person?.name ?? p.personName} online={p.online} calm={p.calm} corrected={corrected.has(sheet.valueId)} onClose={closeSheet} onSaving={onSaving} onSaved={saved} onRefused={() => setRefused(true)} /> : null}
      {p.laptop ? <Disclaimer /> : <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />}
      </div>
    </div>
  );
}

type ChartsProps = TrendScreenProps & {
  title: string; markers: string[]; fresh: Series[]; freshRows: ChartRow[]; corrected: ReadonlySet<string>; typed: ReadonlySet<string>;
  /** Opens the sheet of one value; `from` finds what focus goes back to. Absent for a person who may not correct. */
  onCorrect?: (valueId: string, from: string) => void;
  /** "Add a test" is open from the start. */
  adding?: boolean;
};

/** The charts over the values as read last. A test whose last result was moved to another test has no points any more: it is never drawn from what was read before. */
function chartsNow(charts: readonly Chart[], fresh: readonly Series[], tab: readonly Series[], markers: readonly string[]): Chart[] {
  const now = (s: Series): Series => findSeries(fresh, s.markerCode) ?? (markers.includes(s.markerCode) ? undefined : findSeries(tab, s.markerCode)) ?? { ...s, points: [], ...(s.signed ? { signed: [] } : {}) };
  return charts.map((c) => ({ ...c, series: c.series.map(now) }));
}

function TrendCharts(p: ChartsProps) {
  const { t } = useTranslation();
  const words = usePointWords();
  const initial = useMemo<Chart[]>(() => (p.plan.kind === 'preset' ? chartsOfPreset(p.plan.key, p.fresh) : [chartOfTest(p.plan.code, p.fresh)].filter((c): c is Chart => c !== null)), [p.plan, p.fresh]);
  const [charts, setCharts] = useState<Chart[]>(initial);
  const [table, setTable] = useState<Record<number, boolean>>({});
  const [details, setDetails] = useState<{ ids: string[]; n: number; focusId: string } | null>(null);
  const [returnFocus, setReturnFocus] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(p.adding ?? false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [docs, setDocs] = useState<Record<string, DocumentInfo>>({});
  const [boxRef, boxWidth] = useWidth<HTMLDivElement>();
  const byId = useMemo(() => rowsById([...p.rows, ...p.freshRows]), [p.rows, p.freshRows]);
  // the charts follow the data when it is read again (Try again)
  const current = useMemo(() => chartsNow(charts, p.fresh, p.series, p.markers), [charts, p.series, p.fresh, p.markers]);
  const empty = current.every((c) => c.series.every((s) => resultsOf(s).length === 0));
  const correctLabel = (id: string): string => { const i = infoById.get(id); return i ? correctLabelOf(t, words, i) : t('changes.correct'); };
  const title = p.title;
  const latest = p.plan.kind === 'test' ? testGroups(p.fresh, '').flatMap((g) => g.tests).find((e) => e.code === findSeries(p.fresh, (p.plan as { code: string }).code)?.markerCode) : undefined;
  const infoById = (() => { const m = new Map<string, PointInfo>(); for (const c of current) for (const s of c.series) for (const [k, v] of seriesInfo(s, byId)) m.set(k, v); return m; })();
  const pointOf = (id: string) => current.flatMap((c) => c.series).flatMap((s) => s.points).find((x) => x.id === id);
  const asPrintedWord = t('trends.words.asPrinted');
  const aboutWord = t('trends.words.about');
  const cardOf = (id: string): DetailCard | null => {
    const pt = pointOf(id); const i = infoById.get(id);
    if (!pt || !i) return null;
    const d = i.documentId ? docs[i.documentId] : undefined;
    const lab = d ? [d.lab, d.docDate ? dayMonthYear(d.docDate) : null].filter((x): x is string => !!x).join(', ') : '';
    return { corrected: p.corrected.has(id), typed: p.typed.has(id), correctLabel: correctLabel(id), point: pt, markerName: i.seriesName, valueText: i.valueText, unit: i.unit, lab: lab || null, docDate: d?.docDate ?? null, reported: i.reported ? { text: i.reported.text, unit: i.reported.unit, printedRange: i.printedRange ? `${i.printedRange.text} ${i.printedRange.unit}` : null } : null, rangeText: pt.unread ? t('trends.details.range', { range: unreadWords(pt.unread, asPrintedWord) }) : i.printedRange && i.rangeText ? [t('trends.details.range', { range: [i.printedRange.text, i.printedRange.unit, asPrintedWord].join(' ') }), i.approxRange ? [aboutWord, i.approxRange].join(' ') : ''].filter(Boolean).join(', ') : i.rangeText ? t('trends.details.range', { range: `${i.rangeText} ${i.unit}` }) : null };
  };
  // without a host that can open the report there is no "See on report" anywhere
  const see = p.onSee ? (id: string) => { const i = infoById.get(id); if (i) p.onSee?.(i); } : undefined;
  const lastFocus = useRef<string | null>(null);
  const wantDocs = (ids: string[]) => {
    const need = [...new Set(ids.map((id) => infoById.get(id)?.documentId).filter((x): x is string => !!x && !docs[x]))];
    if (need.length === 0 || !p.loadDocs) return;
    void p.loadDocs(need).then((list) => { if (list.length > 0) setDocs((d) => ({ ...d, ...Object.fromEntries(list.map((x) => [x.id, x])) })); });
  };
  const closeDetails = () => { setDetails(null); setReturnFocus(lastFocus.current); };

  // "Add a test" goes with the first chart that draws something: a chart that is only a list takes no other test
  const drawn = current.findIndex((c) => c.series.some((s) => s.points.length > 0));
  const addTest = (code: string) => {
    const target = current[drawn]; const s = p.series.find((x) => x.markerCode === code);
    if (!target || !s) return;
    const r = addSeries(target, s);
    if (r.ok) setCharts((cs) => cs.map((x, i) => (i === drawn ? r.chart : x)));
    setAddOpen(false);
  };
  const wideDetails = p.wide && !p.calm;
  const onCorrect = p.onCorrect;
  // the sheet takes the place of the details: the two are never on top of each other
  const fromPoint = onCorrect ? (id: string) => { setDetails(null); onCorrect(id, `[data-point="${CSS.escape(id)}"]`); } : undefined;
  const fromRow = onCorrect ? (id: string) => { setDetails(null); onCorrect(id, `[data-testid="trend-row-change-${CSS.escape(id)}"]`); } : undefined;

  return (
    <div ref={boxRef}>
      {latest ? (
        <p className={p.calm ? 'trend-latest trend-latest--calm' : 'trend-latest'} data-testid="trend-latest">
          <Spoken spoken={isSigned(latest.latest) ? spokenSigned(latest.latestText, words, unitWords(latest.unit)) : null}>
            <span className="trend-latest__value">{latest.latestText}</span> <span className="trend-latest__unit">{wholeUnits(latest.unit)}</span>
          </Spoken>
          {/* design 142: the same pills as this test's row on the list; no range line */}
          {latest.verified
            ? <span className="trend-latest__status"><RangeStatus none={!!latest.unread} state={latest.status} size={p.calm ? 'calm' : 'standard'} testId="trend-latest-status" sourceDeleted={latest.latest.sourceDeleted} /></span>
            : <span className="trend-latest__status" data-testid="trend-latest-status"><RangeStatus none={!!latest.unread} state={latest.status} size={p.calm ? 'calm' : 'standard'} testId="trend-latest-pill" sourceDeleted={latest.latest.sourceDeleted} /><StatusChip kind="unverified" size={p.calm ? 'calm' : 'standard'} testId="trend-latest" /></span>}
          {latest.unread ? <span className="trend-latest__range" data-testid="trend-latest-range">{wholeUnits(keepSign(t('trends.details.range', { range: unreadWords(latest.unread, asPrintedWord) })))}</span> : null}
        </p>
      ) : null}
      {empty ? <p data-testid="trend-empty">{t('trends.chart.empty', { test: title })}</p> : null}
      {current.map((chart, idx) => {
        const n = idx + 1;
        if (chart.series.every((s) => resultsOf(s).length === 0)) return null;
        const names: Record<string, string> = {}; const valueTexts: Record<string, string> = {}; const uw: Record<string, string> = {}; const printed: Record<string, { text: string; unit: string; approx: string | null }> = {};
        for (const s of chart.series) {
          names[s.markerCode] = seriesName(s); uw[s.unit] = unitWords(s.unit);
          for (const pt of s.points) { const i = infoById.get(pt.id); if (i) { valueTexts[pt.id] = i.valueText; if (i.printedRange) printed[pt.id] = { ...i.printedRange, approx: i.approxRange }; } }
        }
        const reportedTexts: Record<string, string> = {};
        for (const s of chart.series) for (const pt of s.points) { const i = infoById.get(pt.id); if (i?.reported) reportedTexts[pt.id] = [t('trends.details.reported', { value: i.reported.text, unit: i.reported.unit }), i.printedRange ? t('trends.details.printed', { range: `${i.printedRange.text} ${i.printedRange.unit}` }) : ''].filter(Boolean).join('. '); }
        const cards = details && details.n === n ? details.ids.map(cardOf).filter((c): c is DetailCard => c !== null) : [];
        const panel = cards.length > 0 && wideDetails ? <PointDetails cards={cards} online={p.online} panel onClose={closeDetails} onSee={see} onCorrect={fromPoint} /> : null;
        return (
          <div key={n}>
            {current.length > 1 ? <h2 data-testid={`trend-heading-${n}`}>{chart.series.map((s) => names[s.markerCode]).join(', ')}</h2> : null}
            <div className="trend-group">
            <TrendChart
              n={n} personName={p.person?.name ?? null} series={chart.series} names={names} valueTexts={valueTexts} unitWords={uw} selected={chart.selectedBandOf ?? chart.series[0]?.markerCode ?? ''}
              view={table[n] ? 'table' : 'chart'} scale={p.calm ? 'calm' : 'standard'} width={Math.max(240, boxWidth - 2 * space[3])} online={p.online} printed={printed} reportedTexts={reportedTexts} returnFocusId={returnFocus}
              onSelect={(code) => setCharts((cs) => cs.map((c, ci) => (ci === idx ? selectBand(c, code) : c)))}
              onOpen={(ids) => { lastFocus.current = ids[0] ?? null; setReturnFocus(null); setDetails({ ids, n, focusId: ids[0] ?? '' }); wantDocs(ids); }}
              onToggleView={() => setTable((tb) => ({ ...tb, [n]: !tb[n] }))} onSee={see} panel={panel}
              corrected={p.corrected} typed={p.typed} onCorrect={fromRow} correctLabel={correctLabel}
              actions={idx === drawn ? (p.calm
                ? <button type="button" className="btn btn-outlined" data-testid="trend-more" onClick={() => setMoreOpen(true)}>{t('trends.chart.moreMenu')}</button>
                : <button type="button" className="btn btn-outlined" data-testid="trend-add" aria-disabled={p.online ? undefined : 'true'} onClick={() => { if (p.online) setAddOpen(true); }}>{p.online ? t('trends.chart.add') : t('trends.offline')}</button>) : null}
            />
            </div>
            {p.waiting && p.waiting.count > 0 ? <p className="trend-waiting" data-testid={`trend-waiting-${n}`}>{t('trends.chart.waitingMore', { count: p.waiting.count })}</p> : null}
            {cards.length > 0 && !wideDetails ? <PointDetails cards={cards} calm={p.calm} online={p.online} onClose={closeDetails} onSee={see} onCorrect={fromPoint} /> : null}
          </div>
        );
      })}
      {p.waiting && p.waiting.count > 0 && current.length === 0 ? <p data-testid="trend-waiting-1">{t('trends.chart.waitingOnly', { count: p.waiting.count, test: title })}</p> : null}
      {addOpen && current[drawn] ? <AddTest chart={current[drawn]} series={p.series} online={p.online} onAdd={addTest} onClose={() => setAddOpen(false)} onOpenOwn={(code) => { setAddOpen(false); p.onOpenOwn(code); }} /> : null}
      {moreOpen ? (
        <dialog className="trend-add-sheet" data-testid="trend-more-sheet" ref={(d) => { if (d && !d.open) d.showModal(); }} aria-label={t('trends.chart.moreMenu')} onCancel={(e) => { e.preventDefault(); setMoreOpen(false); }}>
          <div className="trend-details-head">
            <h2>{t('trends.chart.moreMenu')}</h2>
            <button type="button" className="btn btn-outlined trend-close" data-testid="trend-more-close" onClick={() => setMoreOpen(false)}>{t('trends.details.close')}</button>
          </div>
          <button type="button" className="btn btn-outlined" data-testid="trend-add" onClick={() => { setMoreOpen(false); setAddOpen(true); }}>{t('trends.chart.add')}</button>
        </dialog>
      ) : null}
    </div>
  );
}
