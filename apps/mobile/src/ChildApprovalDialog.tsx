import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Banner, Body, Button, Heading, Sheet } from './kit.tsx';

export interface ChildApprovalProps {
  name: string;
  age: number;
  /** Full name of the person who added the child; empty once that person has left the family. */
  addedBy: string;
  confirming?: boolean;
  /** Only the confirm step of "Decline" (STORY-110 AC16): nothing can be approved there. */
  confirmOnly?: boolean;
  status?: 'idle' | 'approving' | 'declining' | 'failed';
  result?: 'declined' | null;
  online?: boolean;
  onApprove: () => void;
  onDecline: () => void;
  onConfirmDecline: () => void;
  onCancel: () => void;
}

/** The owner's approval sheet for a waiting child (STORY-092 AC7). Decline deletes the profile and the parent's agreement, after one confirm; the creator is told nothing (B2). */
export function ChildApprovalDialog(p: ChildApprovalProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const working = p.status === 'approving' || p.status === 'declining';
  if (p.result === 'declined') return <Banner testID="approval-snackbar">{t('family.child.declined')}</Banner>;
  const off = !online || working;
  const first = p.addedBy.split(' ')[0] ?? p.addedBy;
  return (
    <Sheet onClose={p.onCancel}>
      {p.confirmOnly ? null : <>
      <Heading testID="approval-name">{p.name}</Heading>
      <Body testID="approval-age">{t('family.list.age', { age: p.age })}</Body>
      {p.addedBy ? <Body testID="approval-by">{t('family.child.addedBy', { name: p.addedBy })}</Body> : null}
      {p.status === 'failed' ? <Banner testID="approval-banner" error>{t('family.nothingChanged')}</Banner> : null}
      {!online ? <Body testID="approval-reason" muted live>{t('family.needsConnection')}</Body> : null}
      <Button kind="primary" testID="approval-approve" label={p.status === 'approving' ? t('family.child.approving') : t('family.child.approve')} disabled={off} onPress={p.onApprove} />
      <Button kind="outlined" testID="approval-decline" label={t('family.child.decline')} disabled={off} onPress={p.onDecline} />
      </>}
      {p.confirming ? (
        <View>
          <Body testID="approval-confirm-text">{[t('family.child.declineConfirm', { name: p.name }), first ? t('family.child.notTold', { name: first }) : ''].filter(Boolean).join(' ')}</Body>
          <Button kind="outlined" testID="approval-confirm-cancel" label={t('common.cancel')} onPress={p.onCancel} />
          <Button kind="primary" testID="approval-confirm-yes" label={p.status === 'declining' ? t('family.child.declining') : t('family.child.declineYes')} disabled={working || !online} onPress={p.onConfirmDecline} />
        </View>
      ) : null}
    </Sheet>
  );
}
