import { useTranslation } from 'react-i18next';
import type { ExportView } from '@fhr/core';
import { BackButton, Banner, Body, Button, Screen, Title } from './kit.tsx';
import { formatDate } from '@fhr/i18n';

export interface ExportScreenProps {
  scope: 'mine' | 'family';
  view: ExportView;
  /** The owner's last family export, ISO time; null when there is none or it is not known. Family only. */
  lastExport?: string | null;
  onStart: () => void;
  onBack: () => void;
}

/** CN-6 Download my data (scope "mine") and SC-6 Export everything I can see (scope "family"), Android. Words carry every state; the button is the main action. */
export function ExportScreen({ scope, view, lastExport, onStart, onBack }: ExportScreenProps) {
  const { t } = useTranslation();
  const running = view.k === 'running';
  const partial = view.k === 'done' && view.missing > 0;
  const retry = view.k === 'failed' || partial;
  return (
    <Screen
      header={running ? undefined : <BackButton testID="export-back" onPress={onBack} />}
      footer={<Button kind="primary" testID={retry ? 'export-retry' : 'export-start'} disabled={running} onPress={onStart} label={retry ? t('export.retry') : scope === 'family' ? t('export.startFamily') : t('export.start')} />}
    >
      <Title>{scope === 'family' ? t('export.titleFamily') : t('export.titleMine')}</Title>
      <Body>{scope === 'family' ? t('export.bodyFamilyPhone') : t('export.bodyMinePhone')}</Body>
      {scope === 'family' ? <Body testID="export-last">{lastExport ? t('export.last', { date: formatDate(lastExport) }) : t('export.lastNever')}</Body> : <Body muted>{t('export.noteMine')}</Body>}
      {view.k === 'failed' ? (
        <Banner error testID="export-error">
          {view.code === 'offline' ? t('export.offline') : view.code === 'owner_only' ? t('export.ownerOnly') : view.code === 'log_failed' ? t('export.logFailed') : view.code === 'archive_too_large' ? t('export.tooLarge') : t('export.error')}
        </Banner>
      ) : null}
      {running ? (
        <>
          <Body testID="export-progress" live>{view.total === 0 ? t('common.loading') : t('export.progress', { done: view.done, total: view.total })}</Body>
          <Body>{t('export.keepOpenPhone')}</Body>
        </>
      ) : null}
      {view.k === 'done' ? (
        <>
          <Body testID="export-done" live>{t('export.done')}</Body>
          <Body>{view.files === 0 && view.missing === 0 ? t('export.doneEmpty') : t('export.doneWherePhone')}</Body>
        </>
      ) : null}
      {partial ? <Banner error testID="export-partial">{t('export.partial', { count: view.missing })}</Banner> : null}
    </Screen>
  );
}
