import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dayMonthYear, isSigned, markerName, presetsWithResults, signedOf, spokenSigned, testGroups, unitWords, type PresetKey, type Series, type TestEntry } from '@fhr/core';
import { RangeStatus } from '../RangeStatus.tsx';
import { Spoken } from '../Spoken.tsx';
import { usePointWords } from './words.ts';
import { wholeUnits } from '../Units.tsx';
import { groupLabel, presetLabel } from './labels.ts';

export interface WaitingInfo { count: number; /** The person who may check them, for people who may not. */ by: string | null; canConfirm: boolean; onCheck?: () => void }

export interface TrendsTabProps {
  calm: boolean; series: Series[]; query: string; onQuery: (q: string) => void;
  onOpenTest: (code: string) => void; onOpenPreset: (key: PresetKey) => void; onMore: () => void;
  waiting?: WaitingInfo; emptyKind: 'none' | 'read' | 'not_shown'; addReport?: ReactNode;
}

function Row({ e, calm }: { e: TestEntry; calm: boolean }) {
  const { t } = useTranslation();
  const words = usePointWords();
  const spoken = isSigned(e.latest) ? spokenSigned(e.latestText, words, unitWords(e.unit)) : null;
  return (
    <>
      <span className="trends-row-name">{wholeUnits(markerName(e.code))}</span>
      <span className="trends-row-count" data-testid={`trends-row-count-${e.code}`}>{t('trends.row.count', { count: e.count })}</span>
      <span className="trends-row-latest" data-testid={`trends-row-latest-${e.code}`}><Spoken spoken={spoken}>{wholeUnits(t('trends.row.latest', { value: e.latestText, unit: e.unit }))}</Spoken></span>
      <span className="trends-row-status"><RangeStatus state={e.status} size={calm ? 'calm' : 'standard'} testId={`trends-row-status-${e.code}`} /></span>
      <span className="trends-row-last" data-testid={`trends-row-last-${e.code}`}>{t('trends.row.last', { date: dayMonthYear(e.lastDate) })}</span>
    </>
  );
}

/** The host's "Add a report" entry. The button inside it is the one the tests and people reach as `trends-empty-add` (its drop hint is not part of it). */
function EmptyAdd({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { ref.current?.querySelector('[data-testid="add-report"]')?.setAttribute('data-testid', 'trends-empty-add'); });
  return <div ref={ref}>{children}</div>;
}

/** The grouped list of tests with results. */
export function TestList({ series, query, calm, onOpenTest }: { series: Series[]; query: string; calm: boolean; onOpenTest: (code: string) => void }) {
  const { t } = useTranslation();
  const groups = testGroups(series, query);
  if (groups.length === 0) return <p data-testid="trends-no-match">{t('trends.noMatch')}</p>;
  return (
    <div className="trends-list" data-testid="trends-list" role="group" aria-label={t('trends.tests')}>
      {groups.map((g) => (
        <section key={g.key}>
          <h2 data-testid={`trends-group-${g.key}`} className="trends-group">{groupLabel(t, g.key)}</h2>
          <ul className="trends-rows">
            {g.tests.map((e) => (
              <li key={e.code}>
                <button type="button" className="trends-row" data-testid={`trends-row-${e.code}`} onClick={() => onOpenTest(e.code)}><Row e={e} calm={calm} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** TR-1 content below the title: presets, search, the list, the waiting and empty states. */
export function TrendsTab(p: TrendsTabProps) {
  const { t } = useTranslation();
  const hasResults = p.series.some((s) => s.points.length > 0 || signedOf(s).length > 0);
  const presets = presetsWithResults(p.series, p.calm);
  const waitingPanel = p.waiting && p.waiting.count > 0 ? (
    <div className="trends-waiting-panel" data-testid="trends-waiting">
      <p>{t('trends.waiting', { count: p.waiting.count })}</p>
      {p.waiting.canConfirm && p.waiting.onCheck ? <button type="button" className="btn btn-primary" data-testid="trends-waiting-check" onClick={p.waiting.onCheck}>{t('trends.check')}</button> : null}
      {!p.waiting.canConfirm && p.waiting.by ? <p data-testid="trends-waiting-by">{t('trends.waitingBy', { name: p.waiting.by })}</p> : null}
    </div>
  ) : null;
  if (!hasResults) {
    return (
      <>
        {waitingPanel}
        {!waitingPanel && p.emptyKind === 'not_shown' ? <p data-testid="trends-empty-read">{t('summary.notShown')}</p> : null}
        {!waitingPanel && p.emptyKind === 'read' ? <p data-testid="trends-empty-read">{t('trends.emptyRead')}</p> : null}
        {!waitingPanel && p.emptyKind === 'none' ? (
          <>
            <p data-testid="trends-empty">{t('calm.tab.noReports')}</p>
            {p.addReport ? <EmptyAdd>{p.addReport}</EmptyAdd> : null}
          </>
        ) : null}
      </>
    );
  }
  const presetCards = presets.length > 0 ? (
    <div className={p.calm ? 'trends-presets trends-presets--calm' : 'trends-presets'} data-testid="trends-presets" role="group" aria-label={t('trends.presets')}>
      {presets.map((k) => (
        <button key={k} type="button" className="btn btn-outlined trends-preset" data-testid={`trends-preset-${k}`} onClick={() => p.onOpenPreset(k)}>{presetLabel(t, k)}</button>
      ))}
    </div>
  ) : null;
  const more = p.waiting && p.waiting.count > 0 ? <p data-testid="trends-waiting-more">{t('trends.waitingMore', { count: p.waiting.count })}</p> : null;
  if (p.calm) {
    return (
      <>
        {presetCards}
        <button type="button" className="btn btn-outlined trends-more" data-testid="trends-more" onClick={p.onMore}>{t('trends.more')}</button>
        {more}
      </>
    );
  }
  return (
    <>
      {presetCards}
      <label className="field-label" htmlFor="trends-search">{t('trends.search')}</label>
      <input id="trends-search" type="search" className="field trends-search" data-testid="trends-search" autoComplete="off" value={p.query} onChange={(e) => p.onQuery(e.target.value)} />
      <TestList series={p.series} query={p.query} calm={false} onOpenTest={p.onOpenTest} />
      {more}
    </>
  );
}
