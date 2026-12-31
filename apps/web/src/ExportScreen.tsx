import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { exportIsDue, type ExportView } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';

export interface ExportScreenProps {
  scope: 'mine' | 'family';
  view: ExportView;
  online: boolean;
  /** The owner's last family export, ISO time; null when there is none or it is not known. Family only. */
  /** The time of the last saved family export; null: the server has none in the 12 months its log keeps; undefined: not known (`lastFailed` says whether it is still being read). */
  lastExport?: string | null;
  lastFailed?: boolean;
  /** The browser cannot write straight to disk, so the whole file is held in memory until it is saved. */
  bufferWarning?: boolean;
  onStart: () => void;
  onBack: () => void;
}

/** CN-6 Download my data (scope "mine") and SC-6 Export everything I can see (scope "family"), web. Words, not colour or motion, carry every state. */
export function ExportScreen({ scope, view, online, lastExport, lastFailed, bufferWarning, onStart, onBack }: ExportScreenProps) {
  const { t } = useTranslation();
  const running = view.k === 'running';
  const partial = view.k === 'done' && view.missing > 0;
  const finished = view.k === 'done' && view.missing === 0;
  const noRetry = view.k === 'failed' && (view.code === 'owner_only' || view.code === 'archive_too_large');
  const retry = (view.k === 'failed' && !noRetry) || partial;
  const offline = !online && !running;
  const offlineFailure = view.k === 'failed' && view.code === 'offline';
  const mainDisabled = running || offline;

  // Focus goes to the status heading when the export starts and when it ends, never to the page body (WCAG 2.4.3). The first render keeps the page title's focus.
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (view.k !== 'idle') heading.current?.focus({ preventScroll: true });
  }, [view.k]);

  const typeName = (type: string): string => {
    switch (type) {
      case 'lab_report': return t('export.type.lab_report');
      case 'prescription': return t('export.type.prescription');
      case 'imaging_report': return t('export.type.imaging_report');
      case 'discharge_summary': return t('export.type.discharge_summary');
      case 'consultation_note': return t('export.type.consultation_note');
      case 'vaccination': return t('export.type.vaccination');
      case 'bill': return t('export.type.bill');
      case 'insurance_policy': return t('export.type.insurance_policy');
      default: return t('export.type.other');
    }
  };
  /** "Lab report, 14 Mar 2026": what the reader can recognise. No lab name, doctor or person. */
  const missingLine = (m: { docType: string; docDate: string | null } | undefined): string => (m?.docDate ? t('export.missingItem', { what: typeName(m.docType), date: formatDate(m.docDate) }) : t('export.missingItemNoDate', { what: typeName(m?.docType ?? 'other') }));
  const label = running ? t('export.working') : finished ? t('export.doneButton') : retry ? t('export.retry') : scope === 'family' ? t('export.startFamily') : t('export.start');
  const testId = finished ? 'export-finish' : noRetry ? 'export-back-main' : retry ? 'export-retry' : 'export-start';
  const act = () => { if (mainDisabled) return; if (finished || noRetry) onBack(); else onStart(); };
  const reason = offline || offlineFailure;
  const main = (
    <button type="button" className="btn btn-primary" data-testid={testId} aria-disabled={mainDisabled} aria-describedby={reason ? 'export-reason-text' : undefined} onClick={act}>{noRetry ? t('common.back') : label}</button>
  );

  return (
    <main className="page" data-testid="export-screen" data-scope={scope}>
      {online ? null : <p className="banner banner-error" role="status" data-testid="offline-banner">{t('common.offlineBanner')}</p>}
      <button type="button" className="btn btn-text btn-back" data-testid="export-back" aria-disabled={running} onClick={() => { if (!running) onBack(); }}>{t('common.back')}</button>
      <PageTitle testId="export-title">{scope === 'family' ? t('export.titleFamily') : t('export.titleMine')}</PageTitle>
      <p>{scope === 'family' ? t('export.bodyFamily') : t('export.bodyMine')}</p>
      {scope === 'family' ? (
        <>
          {lastExport ? <p data-testid="export-last">{t('export.last', { date: formatDate(lastExport) })}</p> : <p>{lastExport === null ? t('export.lastNever') : lastFailed ? t('export.lastUnknown') : t('export.lastChecking')}</p>}
          {lastExport === null ? <p data-testid="export-habit">{t('export.habit')}</p> : null}
          {exportIsDue(lastExport, new Date()) ? <p data-testid="export-due">{t('export.due')}</p> : null}
        </>
      ) : <p className="note" data-testid="export-note-others">{t('export.noteMine')}</p>}
      {bufferWarning ? <p className="note" data-testid="export-buffer-warning">{t('export.bufferWarning')}</p> : null}
      {running ? <h2 ref={heading} tabIndex={-1} className="block-title" data-testid="export-status">{t('export.working')}</h2> : null}
      {view.k === 'failed' ? (
        <>
          <h2 ref={heading} tabIndex={-1} className="block-title" data-testid="export-status">{t('export.failedTitle')}</h2>
          {offlineFailure ? null : (
            <p className="banner banner-error" role="alert" data-testid="export-error">
              {view.code === 'owner_only' ? t('export.ownerOnly') : view.code === 'archive_too_large' ? t('export.tooLarge') : view.code === 'unavailable' ? t('export.unavailable') : t('export.error')}
            </p>
          )}
        </>
      ) : null}
      {running ? (
        <>
          <p role="status" data-testid="export-progress">{view.total === 0 ? t('common.loading') : t('export.progress', { done: Math.min(view.done + 1, view.total), total: view.total })}</p>
          <p data-testid="export-keep-open">{t('export.keepOpen')}</p>
        </>
      ) : null}
      {view.k === 'done' ? (
        <div data-testid="export-done">
          <h2 ref={heading} tabIndex={-1} className="block-title">{t('export.done')}</h2>
          <p>{view.files === 0 && view.missing === 0 ? (scope === 'family' ? t('export.doneEmptyFamily') : t('export.doneEmpty')) : t('export.doneWhere')}</p>
        </div>
      ) : null}
      {reason ? <p id="export-reason-text" role="status" data-testid="export-reason">{t('family.needsConnection')}</p> : null}
      {partial ? (
        <div className="banner" role="status" data-testid="export-partial">
          <p>{t('export.partial', { count: view.missing })}</p>
          <ul>{(view.missingIds ?? []).map((id) => <li key={id} data-testid={`export-missing-${id}`}>{missingLine(view.missingInfo?.[id])}</li>)}</ul>
          <p>{t('export.partialRetry')}</p>
          {main}
        </div>
      ) : main}
    </main>
  );
}
