import { useTranslation } from 'react-i18next';
import type { WithdrawalDates } from '@fhr/core';
import { Banner, Body, Button, Screen, Title, useScale } from './kit.tsx';
import { indiaDate, indiaDateTime } from './indiaDate.ts';
import { LoadState } from './LoadState.tsx';

export interface WithdrawConsentProps {
  name: string;
  kind: 'adult' | 'child';
  /** The server's dates; null while they load (the button waits and no date is shown). */
  dates: WithdrawalDates | null;
  /** A handover invite is open for this person and will stop working. */
  hasOpenInvite: boolean;
  state: 'ready' | 'saving' | 'error' | 'done' | 'not_allowed';
  online?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** The caller may undo (the owner or the person who added the profile). False: the copy says who can undo instead of promising it. Default true. */
  mayUndo?: boolean;
  /** A line above "Withdraw consent" (STORY-110 3b: how to undo from "needs an update"). */
  note?: string;
  /** Load the dates again after they failed to load. */
  onRetry?: () => void;
  /** After success (OK) and from the not-allowed notice (Back): back to Family. */
  onDone: () => void;
}

/** FS-11 Withdraw consent, a full screen on Android (STORY-101 AC9). Standard sizes. The dates are the server's. "Cancel" comes first; the destructive button is last. */
export function WithdrawConsentScreen(p: WithdrawConsentProps) {
  const { t } = useTranslation();
  const { look } = useScale();
  const online = p.online ?? true;
  const saving = p.state === 'saving';
  const d = p.dates;
  const disabled = !d || saving || !online;
  const mayUndo = p.mayUndo ?? true;
  if (p.state === 'not_allowed') {
    return (
      <Screen center={look} footer={<Button kind="primary" testID="withdraw-back" label={t('common.back')} onPress={p.onDone} />}>
        <Title testID="withdraw-title">{t('family.withdraw.cannot', { name: p.name })}</Title>
      </Screen>
    );
  }
  if (p.state === 'done') {
    return (
      <Screen center={look} footer={<Button kind="primary" testID="withdraw-ok" label={t('common.ok')} onPress={p.onDone} />}>
        <Title testID="withdraw-title">{t('family.withdraw.title', { name: p.name })}</Title>
        <Body testID="withdraw-done" live>{(mayUndo ? t('family.withdraw.done', { name: p.name, date: d ? indiaDateTime(d.undoUntil, t) : '' }) : t('family.withdraw.doneNoUndo', { name: p.name, date: d ? indiaDateTime(d.undoUntil, t) : '' }))}</Body>
      </Screen>
    );
  }
  return (
    <Screen
      footer={(
        <>
          {p.note ? <Body testID="held-undo-update">{p.note}</Body> : null}
          {!online ? <Body testID="withdraw-offline-reason" muted live>{t('family.needsConnection')}</Body> : null}
          {/* the look: the safe choice is the filled one, the other is words in the error colour */}
          <Button kind={look ? 'primary' : 'outlined'} testID="withdraw-cancel" label={t('common.cancel')} disabled={saving} onPress={p.onCancel} />
          <Button kind={look ? 'text' : 'primary'} danger testID="withdraw-confirm" label={saving ? t('family.withdraw.working') : t('family.withdraw.cta')} disabled={disabled} onPress={p.onConfirm} />
        </>
      )}
    >
      <Title testID="withdraw-title">{t('family.withdraw.title', { name: p.name })}</Title>
      <Body>{p.kind === 'child' ? t('family.withdraw.askedChild', { name: p.name }) : t('family.withdraw.askedAdult', { name: p.name })}</Body>
      {mayUndo ? <Body>{t('family.withdraw.hidden', { name: p.name })}</Body> : null}
      {d ? (
        <>
          <Body>{mayUndo ? t('family.withdraw.undoUntil', { date: indiaDateTime(d.undoUntil, t) }) : t('family.withdraw.confirmNoUndo', { name: p.name, date: indiaDateTime(d.undoUntil, t) })}</Body>
          <Body>{t('family.withdraw.deleteBy', { name: p.name, date: indiaDate(d.deleteBy), backup: indiaDate(d.backupsGoneBy) })}</Body>
        </>
      ) : p.state === 'error' ? (
        <LoadState wordsTestID="withdraw-loadfailed" retryTestID="withdraw-retry" onRetry={() => p.onRetry?.()}>
          <Banner testID="withdraw-loadfailed" error>{t('common.loadFailed')}</Banner>
          <Button kind="outlined" testID="withdraw-retry" label={t('common.tryAgain')} onPress={() => p.onRetry?.()} />
        </LoadState>
      ) : <Body muted live>{t('common.loading')}</Body>}
      {p.hasOpenInvite ? <Body>{t('family.withdraw.invite', { name: p.name })}</Body> : null}
      {p.state === 'error' && d ? <Banner testID="withdraw-banner" error>{t('family.nothingChanged')}</Banner> : null}
    </Screen>
  );
}
