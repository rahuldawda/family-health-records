import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { todayInIndia } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { space } from '@fhr/ui';
import { Banner, Body, BackButton, Button, Group, Heading, Screen, Sheet, Title, useScale } from './kit.tsx';

export interface LeaveRequestItem { id: string; name: string; requestedAt: string; goes: number; stays: number }
export interface LeaveRequestsScreenProps {
  requests: LeaveRequestItem[];
  /** The request the owner is being asked to confirm. Approving moves a person's page out of the family for good, so it asks once. */
  confirmId?: string | null;
  busy?: 'idle' | 'working' | 'failed';
  /** While busy: which request and which answer, so only that button changes its words. */
  workingId?: string;
  action?: 'approve' | 'decline';
  online?: boolean;
  /** The owner has just declined a request. */
  declined?: boolean;
  onBack?: () => void;
  onApprove: (id: string) => void;
  onConfirmApprove: () => void;
  onCancelApprove: () => void;
  onDecline: (id: string) => void;
}

/** FS-8 Leave requests (owner, STORY-068 AC2, AC3, AC7, AC10): each request says what goes with the person and what stays. */
export function LeaveRequestsScreen(p: LeaveRequestsScreenProps) {
  const { t } = useTranslation();
  const { look } = useScale();
  const online = p.online ?? true;
  const busy = p.busy ?? 'idle';
  const working = busy === 'working';
  const off = !online || working;
  const confirming = p.requests.find((r) => r.id === p.confirmId) ?? null;
  return (
    <Screen header={p.onBack ? <BackButton testID="requests-back" onPress={p.onBack} page={t('family.list.title')} /> : undefined}>
      <Title testID="requests-title">{t('family.requests.title')}</Title>
      {busy === 'failed' ? <Banner testID="requests-banner" error>{t('family.nothingChanged')}</Banner> : null}
      {p.declined ? <Banner testID="requests-notice">{t('family.requests.declined')}</Banner> : null}
      {p.requests.length === 0 ? <Body testID="requests-empty" muted>{t('family.requests.empty')}</Body> : null}
      {!online && p.requests.length > 0 ? <Body testID="requests-reason" muted live>{t('family.needsConnection')}</Body> : null}
      <Group>
        {p.requests.map((r) => (
          <View key={r.id} testID={`leave-request-${r.id}`} style={look ? { paddingBottom: space[4] } : { paddingHorizontal: space[4], paddingBottom: space[4] }}>
            <Heading>{t('family.requests.asks', { name: r.name })}</Heading>
            <Body muted>{t('family.requests.on', { date: formatDate(todayInIndia(new Date(r.requestedAt))) })}</Body>
            <Body>{r.goes === 0 ? t('family.requests.goesNone', { name: r.name }) : t('family.requests.goes', { name: r.name, count: r.goes })}</Body>
            <Body>{r.stays === 0 ? t('family.requests.staysNone', { name: r.name }) : t('family.requests.stays', { name: r.name, count: r.stays })}</Body>
            <Button kind={look ? 'outlined' : 'primary'} tight={look} testID={`leave-approve-${r.id}`} label={t('family.requests.approve')} hint={t('family.requests.asks', { name: r.name })} disabled={off} onPress={() => p.onApprove(r.id)} />
            <Button kind={look ? 'text' : 'outlined'} tight={look} testID={`leave-decline-${r.id}`} label={working && p.workingId === r.id && p.action === 'decline' ? t('family.requests.declining') : t('family.requests.decline')} hint={t('family.requests.asks', { name: r.name })} disabled={off} onPress={() => p.onDecline(r.id)} />
          </View>
        ))}
      </Group>
      {confirming ? (
        <Sheet onClose={p.onCancelApprove}>
          <Heading>{t('family.requests.asks', { name: confirming.name })}</Heading>
          <Body testID="leave-approve-text">{t('family.requests.approveConfirm')}</Body>
          <Button kind="outlined" testID="leave-approve-cancel" label={t('common.cancel')} onPress={p.onCancelApprove} />
          <Button kind="primary" testID="leave-approve-yes" label={working && p.action === 'approve' ? t('family.requests.approving') : t('family.requests.approveYes')} disabled={off} onPress={p.onConfirmApprove} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
