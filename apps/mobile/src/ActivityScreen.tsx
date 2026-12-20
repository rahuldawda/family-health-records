import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { todayInIndia } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { Body, Button, Screen, Title, BackButton } from './kit.tsx';

export type ActivityActor = { kind: 'member'; name: string } | { kind: 'former' } | { kind: 'system' };
export type ActivitySubject = { name: string } | { hidden: true } | null;
export interface ActivityEntry {
  id: string; at: string; action: string; actor: ActivityActor; subject?: ActivitySubject; role?: 'owner' | 'caregiver' | 'member' | 'viewer';
}
export interface ActivityScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  entries: ActivityEntry[];
  status?: 'idle' | 'loading' | 'error' | 'offline';
  hasMore?: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
}

/** SC-4 Activity (STORY-071, Android): newest first, who did what, with the date. More entries load with the "Show more" button (`activity-more`). Rows are not links in slice 3. */
export function ActivityScreen(p: ActivityScreenProps) {
  const { t } = useTranslation();
  const status = p.status ?? 'idle';
  const sorted = [...p.entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const sentence = (e: ActivityEntry): string => {
    const actor = e.actor.kind === 'member' ? e.actor.name : e.actor.kind === 'former' ? t('activity.former') : t('activity.system');
    const subject = e.subject && 'name' in e.subject ? e.subject.name : t('activity.someone');
    if (e.action === 'invite') return t('activity.invite', { actor });
    if (e.action === 'join') return t('activity.join', { actor });
    if (e.action === 'consent_withdraw') return t('activity.consentWithdraw', { actor });
    if (e.action === 'consent_undo') return t('activity.consentUndo', { actor });
    if (e.action === 'handover') return t('activity.handover', { actor });
    if (e.action === 'leave') return t('activity.leave', { actor });
    if (e.action === 'remove') return t('activity.remove', { actor });
    if (e.action === 'role_change' && e.role) {
      return { owner: t('activity.role.owner', { actor, name: subject }), caregiver: t('activity.role.caregiver', { actor, name: subject }), member: t('activity.role.member', { actor, name: subject }), viewer: t('activity.role.viewer', { actor, name: subject }) }[e.role];
    }
    return t('activity.other', { actor });
  };
  return (
    <Screen header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined}>
      <Title testID="activity-title">{t('activity.title')}</Title>
      {status === 'loading' ? <Body muted live>{t('common.loading')}</Body> : null}
      {status === 'offline' ? <Body muted live>{t('activity.offline')}</Body> : null}
      {status === 'error' ? <Button kind="outlined" testID="activity-retry" label={t('common.tryAgain')} onPress={p.onRetry} /> : null}
      {status === 'idle' && sorted.length === 0 ? <Body testID="activity-empty" muted>{t('activity.empty')}</Body> : null}
      {status === 'idle' || status === 'loading' ? sorted.map((e) => (
        <View key={e.id} testID={`activity-entry-${e.id}`} style={{ minHeight: 72, justifyContent: 'center' }}>
          <Body>{sentence(e)} {formatDate(todayInIndia(new Date(e.at)))}</Body>
        </View>
      )) : null}
      {p.hasMore ? <Button kind="outlined" testID="activity-more" label={t('activity.more')} onPress={p.onLoadMore} /> : null}
      <Body testID="activity-footer" muted>{t('activity.footer')}</Body>
    </Screen>
  );
}
