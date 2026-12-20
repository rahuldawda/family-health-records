import { useTranslation } from 'react-i18next';
import { todayInIndia } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';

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

/** SC-4 Activity (STORY-071): newest first, who did what, with the date. The caller looks the names up; this shows what it is given. Rows are not links in slice 3. */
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
    <main className="page">
      {p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId="activity-title">{t('activity.title')}</PageTitle>
      {status === 'loading' ? <p className="note">{t('common.loading')}</p> : null}
      {status === 'offline' ? <p className="note" role="status">{t('activity.offline')}</p> : null}
      {status === 'error' ? <button type="button" className="btn btn-outlined" data-testid="activity-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button> : null}
      {status === 'idle' && sorted.length === 0 ? <p className="note" data-testid="activity-empty">{t('activity.empty')}</p> : null}
      {status === 'idle' || status === 'loading' ? (
        <ul className="rows">
          {sorted.map((e) => (
            <li key={e.id} className="person-row" data-testid={`activity-entry-${e.id}`}>
              <span>{sentence(e)}</span> <span className="note">{formatDate(todayInIndia(new Date(e.at)))}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {p.hasMore ? <button type="button" className="btn btn-outlined" data-testid="activity-more" onClick={p.onLoadMore}>{t('activity.more')}</button> : null}
      <p className="note" data-testid="activity-footer">{t('activity.footer')}</p>
    </main>
  );
}
