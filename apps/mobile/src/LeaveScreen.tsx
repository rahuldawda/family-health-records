import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Banner, Body, BackButton, Button, Group, Heading, Screen, Title, useScale } from './kit.tsx';

export interface LeaveScreenProps {
  /** The owner cannot leave until ownership moves (STORY-068 AC8). */
  isOwner: boolean;
  /** What goes with the person and what stays, from the server's rows. */
  counts: { goes: number; stays: number };
  /** `pending`: the owner has been asked and has not answered. */
  status: 'form' | 'pending';
  /** The owner's last answer was "decline": said once, and the person may ask again. */
  declined?: boolean;
  busy?: 'idle' | 'working' | 'failed';
  online?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onTransfer: () => void;
  /** Withdraws the pending request (FS-9 "Cancel request"). */
  onCancelRequest: () => void;
}

/** FS-9 Leave the family (STORY-068 AC1, AC7, AC8, AC10): the person reads what goes and what stays before asking. Asking sends a request; nothing moves until the owner approves. */
export function LeaveScreen(p: LeaveScreenProps) {
  const { t } = useTranslation();
  const { look } = useScale();
  const online = p.online ?? true;
  const busy = p.busy ?? 'idle';
  const disabled = !online || busy === 'working';
  const { goes, stays } = p.counts;
  const header = <BackButton testID="leave-back" onPress={p.onCancel} page={t('family.list.title')} />;
  const block = (words: ReactNode) => (look ? words : <Group padded>{words}</Group>);

  if (p.isOwner) {
    return (
      <Screen header={header} footer={<Button kind="primary" testID="leave-transfer" label={t('family.roles.transfer')} onPress={p.onTransfer} />}>
        <Title testID="leave-title">{t('family.leave.title')}</Title>
        <Body testID="leave-owner-note">{t('family.leave.ownerNote')}</Body>
      </Screen>
    );
  }
  if (p.status === 'pending') {
    return (
      <Screen
        header={header}
        footer={(
          <>
            {!online ? <Body testID="leave-reason" muted live>{t('family.needsConnection')}</Body> : null}
            <Button kind="outlined" testID="leave-cancel-request" label={busy === 'working' ? t('family.leave.cancelling') : t('family.leave.cancelRequest')} disabled={disabled} onPress={p.onCancelRequest} />
          </>
        )}
      >
        <Title testID="leave-title">{t('family.leave.title')}</Title>
        <Banner testID="leave-pending">{t('family.leave.pending')}</Banner>
        <Body muted>{t('family.leave.pendingNote')}</Body>
        {busy === 'failed' ? <Banner testID="leave-banner" error>{t('family.nothingChanged')}</Banner> : null}
      </Screen>
    );
  }
  return (
    <Screen
      header={header}
      footer={(
        <>
          {!online ? <Body testID="leave-reason" muted live>{t('family.needsConnection')}</Body> : null}
          <Button kind="primary" testID="leave-confirm" label={busy === 'working' ? t('family.leave.working') : t('family.leave.confirm')} disabled={disabled} onPress={p.onConfirm} />
          <Button kind={look ? 'text' : 'outlined'} testID="leave-cancel" label={t('common.cancel')} onPress={p.onCancel} />
        </>
      )}
    >
      <Title testID="leave-title">{t('family.leave.title')}</Title>
      {p.declined ? <Banner testID="leave-declined">{t('family.leave.declined')}</Banner> : null}
      {block(
        <>
          <Heading>{t('family.leave.goesHeading')}</Heading>
          <Body testID="leave-goes">{goes === 0 ? t('family.leave.goesNone') : t('family.leave.goes', { count: goes })}</Body>
        </>,
      )}
      {stays === 0 ? null : block(
        <>
          <Heading>{t('family.leave.staysHeading')}</Heading>
          <Body testID="leave-stays">{t('family.leave.stays', { count: stays })}</Body>
        </>,
      )}
      <Body muted={look}>{t('family.leave.newFamily')}</Body>
      {busy === 'failed' ? <Banner testID="leave-banner" error>{t('family.nothingChanged')}</Banner> : null}
    </Screen>
  );
}
