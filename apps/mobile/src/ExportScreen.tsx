import { useEffect, useRef, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollView } from 'react-native';
import { exportIsDue, type ExportView } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { Icon } from './Icon.tsx';
import { BackButton, Banner, Body, Button, Screen, Title } from './kit.tsx';
import { useColors } from './appearance.tsx';
import { useLook } from './look.ts';
import { DoneLine } from './look-parts.tsx';

const NEWLINE = '\n';

export interface ExportScreenProps {
  scope: 'mine' | 'family';
  view: ExportView;
  /** The time of the last saved family export; null: the server has none in the 12 months its log keeps; undefined: not known (`lastFailed` says whether it is still being read). */
  lastExport?: string | null;
  lastFailed?: boolean;
  /** Whether the phone is online. Undefined counts as online. Offline: "Needs a connection" and the button is off, before the folder picker opens. */
  online?: boolean;
  onStart: () => void;
  onBack: () => void;
  /** The look: the page this was opened from, beside the arrow. */
  page?: string;
}

/** CN-6 Download my data (scope "mine") and SC-6 Export the family's records (scope "family"), Android. Words carry every state; the button is the main action. */
export function ExportScreen({ scope, view, lastExport, lastFailed, online = true, onStart, onBack, page: from }: ExportScreenProps) {
  const { t } = useTranslation();
  const look = useLook();
  const c = useColors();
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  // Somebody who read to the end and then pressed the button in the bar is below the result: each new result brings the page back to it.
  useEffect(() => { if (view.k !== 'idle') page.current?.scrollTo({ y: 0, animated: false }); }, [view.k]);
  const running = view.k === 'running';
  const partial = view.k === 'done' && view.missing > 0;
  const finished = view.k === 'done' && view.missing === 0;
  const noRetry = view.k === 'failed' && (view.code === 'owner_only' || view.code === 'archive_too_large');
  const retry = (view.k === 'failed' && !noRetry) || partial;
  const leftover = view.k === 'failed' ? view.leftover : undefined;
  const offline = (!online && !running) || (view.k === 'failed' && view.code === 'offline');
  const off = running || (!online && !running);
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
  const label = running ? t('export.working') : finished ? t('export.doneButton') : noRetry ? t('common.back') : retry ? t('export.retry') : scope === 'family' ? t('export.startFamily') : t('export.start');
  const testID = finished ? 'export-finish' : noRetry ? 'export-back-main' : retry ? 'export-retry' : 'export-start';
  return (
    <Screen
      scrollRef={page}
      header={running ? undefined : <BackButton testID="export-back" onPress={onBack} page={from} />}
      footer={(
        <>
          {offline ? <Body testID="export-offline" muted live>{t('family.needsConnection')}</Body> : null}
          <Button kind="primary" testID={testID} mark={testID === 'export-start' && !running ? <Icon name="download" color={off ? c.ink3 : c.onAccent} /> : undefined} disabled={off} onPress={finished || noRetry ? onBack : onStart} label={label} />
        </>
      )}
    >
      <Title focus>{scope === 'family' ? t('export.titleFamily') : t('export.titleMine')}</Title>
      {/* What happened comes before the explanation: on a small phone the explanation fills the screen, and the result would be below the part that shows. */}
      {leftover ? (
        <Banner error testID="export-error" title={view.k === 'failed' && view.code === 'owner_only' ? t('export.ownerOnly') : view.k === 'failed' && view.code === 'archive_too_large' ? t('export.tooLarge') : leftover.stopped ? t('export.stopped') : t('export.failedTitle')}>
          {t('export.leftover', { count: 1 })}
          {leftover.file === null ? null : NEWLINE}
          {leftover.file === null ? null : t('export.leftoverName', { file: leftover.file })}
        </Banner>
      ) : null}
      {view.k === 'failed' && view.code !== 'offline' && !leftover ? (
        <Banner error testID="export-error" title={view.code === 'failed' || view.code === 'log_failed' ? t('export.failedTitle') : undefined}>
          {view.code === 'owner_only' ? t('export.ownerOnly') : view.code === 'archive_too_large' ? t('export.tooLarge') : view.code === 'unavailable' ? t('export.unavailable') : t('export.error')}
        </Banner>
      ) : null}
      {running ? (
        <>
          <Body testID="export-progress" live>{view.total === 0 ? t('common.loading') : t('export.progress', { done: Math.min(view.done + 1, view.total), total: view.total })}</Body>
          {look ? <DoneLine part={view.total === 0 ? 0 : view.done / view.total} /> : null}
          <Body muted={look}>{t('export.keepOpenPhone')}</Body>
        </>
      ) : null}
      {view.k === 'done' && !partial ? (
        <>
          <Body testID="export-done" live tight={look}>{t('export.done')}</Body>
          <Body>{view.files === 0 ? (scope === 'family' ? t('export.doneEmptyFamily') : t('export.doneEmpty')) : t('export.doneWherePhone')}</Body>
        </>
      ) : null}
      {partial ? (
        <>
          <Banner testID="export-partial" title={t('export.partial', { count: view.missing })}>{t('export.doneWherePhone')}</Banner>
          {(view.missingIds ?? []).map((id, i, all) => <Body key={id} muted={look} tight={look && i < all.length - 1} testID={`export-missing-${id}`}>{missingLine(view.missingInfo?.[id])}</Body>)}
        </>
      ) : null}
      {/* the look: once there is a result, how it works steps back */}
      <Body muted={look && view.k !== 'idle'}>{scope === 'family' ? t('export.bodyFamilyPhone') : t('export.bodyMinePhone')}</Body>
      {scope === 'family' ? (
        <>
          <Body testID="export-withdrawn">{t('export.withdrawn')}</Body>
          <Body testID="export-last" muted={look}>{lastExport ? t('export.last', { date: formatDate(lastExport) }) : lastExport === null ? t('export.lastNever') : lastFailed ? t('export.lastUnknown') : t('export.lastChecking')}</Body>
          {lastExport === null ? <Body testID="export-habit" muted={look}>{t('export.habit')}</Body> : null}
          {exportIsDue(lastExport, new Date()) ? <Body testID="export-due">{t('export.due')}</Body> : null}
        </>
      ) : <Body muted>{t('export.noteMine')}</Body>}
    </Screen>
  );
}
