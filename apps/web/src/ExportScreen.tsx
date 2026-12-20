import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import type { ExportView } from '@fhr/core';
import { PageTitle } from './Heading.tsx';

export interface ExportScreenProps {
  scope: 'mine' | 'family';
  view: ExportView;
  online: boolean;
  /** The owner's last family export, ISO time; null when there is none or it is not known. Family only. */
  lastExport?: string | null;
  /** The browser cannot write straight to disk, so the whole file is held in memory until it is saved. */
  bufferWarning?: boolean;
  onStart: () => void;
  onBack: () => void;
}


/** CN-6 Download my data (scope "mine") and SC-6 Export everything I can see (scope "family"), web. Words, not colour or motion, carry every state. */
export function ExportScreen({ scope, view, online, lastExport, bufferWarning, onStart, onBack }: ExportScreenProps) {
  const { t } = useTranslation();
  const running = view.k === 'running';
  const partial = view.k === 'done' && view.missing > 0;
  return (
    <main className="page">
      <button type="button" className="btn btn-text btn-back" data-testid="export-back" disabled={running} onClick={onBack}>{t('common.back')}</button>
      <PageTitle>{scope === 'family' ? t('export.titleFamily') : t('export.titleMine')}</PageTitle>
      <p>{scope === 'family' ? t('export.bodyFamily') : t('export.bodyMine')}</p>
      {scope === 'family' ? <p data-testid="export-last">{lastExport ? t('export.last', { date: formatDate(lastExport) }) : t('export.lastNever')}</p> : <p className="note">{t('export.noteMine')}</p>}
      {bufferWarning ? <p className="note" data-testid="export-buffer-warning">{t('export.bufferWarning')}</p> : null}
      {!online && !running ? <p role="status" data-testid="export-offline">{t('export.offline')}</p> : null}
      {view.k === 'failed' ? <p className="banner banner-error" role="alert" data-testid="export-error">{view.code === 'offline' ? t('export.offline') : view.code === 'owner_only' ? t('export.ownerOnly') : view.code === 'log_failed' ? t('export.logFailed') : view.code === 'archive_too_large' ? t('export.tooLarge') : view.code === 'unavailable' ? t('export.unavailable') : t('export.error')}</p> : null}
      {running ? (
        <>
          <p role="status" data-testid="export-progress">{view.total === 0 ? t('common.loading') : t('export.progress', { done: view.done, total: view.total })}</p>
          <p data-testid="export-keep-open">{t('export.keepOpen')}</p>
        </>
      ) : null}
      {view.k === 'done' ? (
        <div role="status" data-testid="export-done">
          <p>{t('export.done')}</p>
          <p>{view.files === 0 && view.missing === 0 ? t('export.doneEmpty') : t('export.doneWhere')}</p>
        </div>
      ) : null}
      {partial ? <p className="banner banner-error" role="alert" data-testid="export-partial">{t('export.partial', { count: view.missing })}</p> : null}
      <button type="button" className="btn btn-primary" data-testid={view.k === 'failed' || partial ? 'export-retry' : 'export-start'} disabled={running || !online} onClick={onStart}>
        {view.k === 'failed' || partial ? t('export.retry') : scope === 'family' ? t('export.startFamily') : t('export.start')}
      </button>
    </main>
  );
}
