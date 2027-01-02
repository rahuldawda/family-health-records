import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues, type ListedValue } from '@fhr/core';
import { correctionsApi } from '../corrections/api.ts';
import { useCorrectedMarks } from '../corrections/useCorrectedMarks.ts';
import { useValueSheet } from '../corrections/useValueSheet.ts';
import { ValueSheet } from '../corrections/ValueSheet.tsx';
import { reviewApi } from '../review/api.ts';
import { Icon } from '../look/Icon.tsx';
import { takeValueFocus } from './visit.ts';
import { LaptopValues } from './LaptopValues.tsx';
import { PhoneValues } from './PhoneValues.tsx';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

const TITLE = '[data-testid="report-values-title"]';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'online' | 'calm'> & { documentId: string; token: () => Promise<string | null>; line: ReactNode; onSee: (value: ListedValue) => void; /** STORY-114: this person may change the report, so its values can be corrected. */ mayChange: boolean; personName: string; /** Standard on a laptop (STORY-133): the values as a list with the paper beside them. */ laptop?: { pages: number | null; onPage: (pageNo: number, valueId: string | null) => void; /** On a phone: the rows under each other, no paper beside them. */ phone?: boolean } | undefined; /** STORY-127: "Add a missing value", for a person who may change a lab report. */ onAdd?: (() => void) | undefined }) {
  const { t } = useTranslation();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  // the "Corrected" mark: ids only, and only once there are values to mark
  const readCorrected = useCallback(async () => { const tk = await getToken(); return tk ? correctionsApi.correctedIds(tk) : null; }, [getToken]);
  const { ids: corrected, saved: markSaved } = useCorrectedMarks(readCorrected, p.online && st.values.length > 0);
  const { sheet, open, close, onSaving } = useValueSheet(TITLE);
  const [refused, setRefused] = useState(false);
  // the mark comes with the new number, never before it
  const saved = useCallback((valueId: string) => { void ctl.refresh(p.documentId).then(() => markSaved(valueId)); }, [ctl, p.documentId, markSaved]);
  const list = { status: st.rereading && !sheet ? ('loading' as const) : st.status, values: st.values, onRetry: () => { if (st.afterChange) document.querySelector<HTMLElement>(TITLE)?.focus(); void ctl.load(p.documentId); }, onCorrect: p.mayChange && !refused ? (v: ListedValue, from: string) => open(v.id, from) : undefined };
  const valueSheet = sheet ? <ValueSheet valueId={sheet.valueId} token={getToken} personName={p.personName} online={p.online} calm={p.calm} corrected={corrected.has(sheet.valueId)} onClose={close} onSaving={onSaving} onSaved={saved} onRefused={() => setRefused(true)} /> : null;
  // back from "Add a missing value": to the button it was opened with, so the report is where it was
  const canAdd = Boolean(p.onAdd) && p.mayChange && !p.inTrash && st.status === 'ready';
  useEffect(() => { if (canAdd && takeValueFocus((x) => x === 'report-add-value')) document.querySelector<HTMLElement>('[data-testid="report-add-value"]')?.focus(); }, [canAdd]);
  // STORY-127: for a person who may change a lab report
  const add = (cls: string): ReactNode => (canAdd ? <button type="button" className={cls} data-testid="report-add-value" aria-disabled={!p.online || undefined} onClick={() => { if (p.online) p.onAdd?.(); }}>{p.laptop ? <Icon name="plus" /> : null}{t('checkAll.missing.add')}</button> : null);
  const lookAdd = add('look-button look-button--text look-add-value');
  if (p.laptop?.phone) return <><PhoneValues {...list} date={p.date} inTrash={p.inTrash} online={p.online} corrected={corrected} line={p.line} pages={p.laptop.pages} onPage={p.laptop.onPage} />{lookAdd}{valueSheet}</>;
  if (p.laptop) return <><LaptopValues {...list} documentId={p.documentId} token={getToken} date={p.date} inTrash={p.inTrash} online={p.online} corrected={corrected} line={p.line} pages={p.laptop.pages} onPage={p.laptop.onPage} add={lookAdd} />{valueSheet}</>;
  return (
    <section className="report-values-section">
      {(st.status === 'ready' && st.values.length > 0) || st.afterChange ? <h2 id="report-values-title" tabIndex={-1} data-testid="report-values-title">{t('reports.values.title')}</h2> : null}
      {p.line}
      <ReportValues {...list} date={p.date} inTrash={p.inTrash} online={p.online} calm={p.calm} onSee={p.onSee} corrected={corrected} />
      {add('btn btn-outlined report-add-value')}
      {valueSheet}
    </section>
  );
}
