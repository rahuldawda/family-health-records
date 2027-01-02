import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LAST_CHECK_HOLD_MS, pressAllowed } from '@fhr/core';
import { space } from '@fhr/ui';
import { formatDate, formatDateTime } from '@fhr/i18n';
import { Icon } from './Icon.tsx';
import { BackButton, Banner, Body, Button, Screen, Sheet, Title, useScale } from './kit.tsx';
import { AtLeft, Bullets } from './look-parts.tsx';

export type DeleteStep = 'explain' | 'confirm' | 'confirm_last' | 'working' | 'done' | 'owner' | 'managed' | 'offline' | 'error';
export interface DeleteResult { requestedAt: string; cancelUntil: string; deleteBy: string; backupsGoneBy: string }
export interface DeleteAccountScreenProps {
  step: DeleteStep;
  result?: DeleteResult;
  /** How many people the sole owner still looks after (step "managed"). */
  count?: number;
  onDownloadFirst: () => void;
  onStart: () => void;
  onKeep: () => void;
  onConfirm: () => void;
  onConfirmLast: () => void;
  onTransfer: () => void;
  onDone: () => void;
  onRetry: () => void;
  /** Step "managed": the way forward, the People page. */
  onOpenPeople?: () => void;
  /** Steps "owner" and "managed": the way back to Your privacy ("Keep my account"). */
  onLeave?: () => void;
  /** The look: the page this was opened from, beside the arrow. Without it the arrow says "Back". */
  page?: string;
}

/** "Yes, delete" of Calm Mode's last check sits where "Delete my account" was, so it ignores presses for its first second: a shaky double tap cannot skip the check. Fresh state on every mount. */
function LastCheckButton({ label, onPress }: { label: string; onPress: () => void }) {
  const shownAt = useRef(0);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    shownAt.current = Date.now();
    const id = setTimeout(() => setArmed(true), LAST_CHECK_HOLD_MS);
    return () => clearTimeout(id);
  }, []);
  const { look } = useScale();
  return <Button kind={look ? 'text' : 'outlined'} danger testID="delete-confirm-last" disabled={!armed} onPress={() => { if (pressAllowed(shownAt.current, Date.now())) onPress(); }} label={label} />;
}

/** The look: the check is a sheet whose red words stand about where "Delete" was, so a shaky double tap on "Delete" must not reach them. Shorter than Calm's second, and nothing to see: nobody reads the question faster. */
const SHEET_HOLD_MS = 600;
function SheetCheckButton({ label, onPress }: { label: string; onPress: () => void }) {
  const shownAt = useRef(Number.POSITIVE_INFINITY); // until the sheet has been shown, no press gets through
  useEffect(() => { shownAt.current = Date.now(); }, []);
  return <Button kind="text" danger testID="delete-confirm" onPress={() => { if (pressAllowed(shownAt.current, Date.now(), SHEET_HOLD_MS)) onPress(); }} label={label} />;
}

/** CN-7 Delete my account (Android). The safe choice ("Keep my account") is the main action and comes before the destructive one; the destructive one is lower, outlined. */
export function DeleteAccountScreen(p: DeleteAccountScreenProps) {
  const { t } = useTranslation();
  const { look } = useScale();
  const { step } = p;
  // the look: the quiet second choice is words, and a page of one message stands in the middle
  const second = look ? 'text' : 'outlined';
  if (step === 'working') return <Screen center={look}><Title>{t('del.title')}</Title><Body testID="delete-working" live>{t('del.working')}</Body></Screen>;
  if (step === 'done' && p.result) {
    return (
      <Screen center={look} footer={<Button kind="primary" testID="delete-done-ok" onPress={p.onDone} label={t('del.ok')} />}>
        <Title>{t('del.received')}</Title>
        <Body testID="delete-done-dates">{t('del.untilDate', { date: formatDateTime(p.result.cancelUntil) })}</Body>
        <Body muted={look}>{t('del.howToKeep')}</Body>
        <Body muted={look}>{t('del.fullyBy', { date: formatDate(p.result.backupsGoneBy) })}</Body>
      </Screen>
    );
  }
  if (step === 'owner') {
    return (
      <Screen center={look} footer={<><Button kind="primary" testID="delete-transfer" onPress={p.onTransfer} label={t('del.transfer')} />{p.onLeave ? <Button kind={second} testID="delete-leave" onPress={p.onLeave} label={t('del.leave')} /> : null}</>}>
        <Title>{t('del.owner')}</Title>
      </Screen>
    );
  }
  if (step === 'managed') {
    return (
      <Screen center={look} footer={<><Button kind="primary" testID="delete-managed-open" onPress={p.onOpenPeople ?? p.onTransfer} label={t('del.managedOpen')} />{p.onLeave ? <Button kind={second} testID="delete-leave" onPress={p.onLeave} label={t('del.leave')} /> : null}</>}>
        <Title>{t('del.title')}</Title>
        <Body testID="delete-managed">{t('del.managed', { count: p.count ?? 0 })}</Body>
      </Screen>
    );
  }
  if (step === 'offline' || step === 'error') {
    return (
      <Screen center={look} footer={<Button kind="primary" testID="delete-retry" onPress={p.onRetry} label={t('del.retry')} />}>
        <Title>{t('del.title')}</Title>
        {step === 'offline' ? <Body testID="delete-offline" live>{t('family.needsConnection')}</Body> : <Banner error testID="delete-error">{t('del.error')}</Banner>}
      </Screen>
    );
  }
  const checking = step === 'confirm' || step === 'confirm_last';
  const last = step === 'confirm_last';
  // drawing 16: the page stays, and each check is a sheet over it
  if (look) return (
    <Screen
      header={<BackButton testID="delete-back" onPress={p.onKeep} page={p.page} />}
      footer={(
        <>
          <Button kind="primary" testID="delete-keep" onPress={p.onKeep} label={t('del.keep')} />
          <Button kind="text" danger testID="delete-start" onPress={p.onStart} label={t('del.start')} />
        </>
      )}
    >
      <Title focus>{t('del.title')}</Title>
      <Body>{t('del.body')}</Body>
      <Bullets lines={[t('del.b4'), t('del.b3'), t('del.b1'), t('del.b8'), t('del.b5'), t('del.b6'), t('del.b7')]} />
      <AtLeft><Button kind="text" flush tight mark={<Icon name="download" />} testID="delete-download-first" onPress={p.onDownloadFirst} label={t('del.downloadFirst')} /></AtLeft>
      {checking ? (
        <Sheet key={step} onClose={p.onKeep}>
          <Title focus>{last ? t('del.lastCheck') : t('del.confirmTitle')}</Title>
          <Button kind="primary" testID="delete-cancel" onPress={p.onKeep} label={t('del.keep')} />
          {last ? <LastCheckButton label={t('del.confirmLast')} onPress={p.onConfirmLast} /> : <SheetCheckButton label={t('del.confirm')} onPress={p.onConfirm} />}
        </Sheet>
      ) : null}
    </Screen>
  );
  if (checking) {
    return (
      <Screen>
        <Title>{last ? t('del.lastCheck') : t('del.confirmTitle')}</Title>
        <Button kind="primary" testID="delete-cancel" onPress={p.onKeep} label={t('del.keep')} />
        {last
          ? <LastCheckButton label={t('del.confirmLast')} onPress={p.onConfirmLast} />
          : <Button kind="outlined" danger testID="delete-confirm" onPress={p.onConfirm} label={t('del.confirm')} />}
      </Screen>
    );
  }
  return (
    <Screen>
      <Title focus>{t('del.title')}</Title>
      <Body>{t('del.body')}</Body>
      <Body>{t('del.b4')}</Body>
      <Body>{t('del.b3')}</Body>
      <Body>{t('del.b1')}</Body>
      <Body>{t('del.b8')}</Body>
      <Body>{t('del.b5')}</Body>
      <Body>{t('del.b6')}</Body>
      <Body>{t('del.b7')}</Body>
      <Button kind="outlined" testID="delete-download-first" onPress={p.onDownloadFirst} label={t('del.downloadFirst')} />
      <Button kind="primary" testID="delete-keep" onPress={p.onKeep} label={t('del.keep')} />
      <View style={{ marginTop: space[4] }}><Button kind="outlined" danger testID="delete-start" onPress={p.onStart} label={t('del.start')} /></View>
    </Screen>
  );
}
