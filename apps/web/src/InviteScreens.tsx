import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { Icon } from './look/Icon.tsx';
import { Outside } from './look/Outside.tsx';

export interface InvitePreview { familyName: string; inviterFirstName: string; memberCount: number }

/** SI-2, the invite. The title names the family once; the line under it says who invited (left out when the invite has no inviter: the set-up script makes the first one)
    and how many have joined (left out at 0). The preview shows nothing else; "Join" starts consent, not Google. */
export function InviteScreen(p: { preview: InvitePreview | null; loading?: boolean; failed?: boolean; error?: 'offline' | 'failed' | null; resume?: boolean; onJoin: () => void; onNotNow: () => void; onRetry: () => void }) {
  const { t } = useTranslation();
  const lines = p.preview ? [p.preview.inviterFirstName.trim() ? t('signin.invite.by', { inviter: p.preview.inviterFirstName.trim() }) : '', p.preview.memberCount > 0 ? t('signin.invite.people', { count: p.preview.memberCount }) : ''].filter(Boolean) : [];
  const notNow = <button type="button" className="look-button look-button--text" data-testid="invite-not-now" onClick={p.onNotNow}>{t('common.notNow')}</button>;
  return (
    <Outside>
      {/* The id exists only once the preview has loaded, so a test or a reader never takes "Checking your invite..." for it. */}
      <div data-testid={p.preview ? 'invite-preview' : 'invite-preview-pending'}>
        {/* The family's name stays out of the tab's title, which a browser keeps in its history. */}
        <PageTitle key={p.preview ? 'invite' : 'checking'} className="look-line" docTitle={t('signin.invite.titlePlain')}>{p.preview ? t('signin.invite.title', { family: p.preview.familyName }) : t('signin.invite.titlePlain')}</PageTitle>
        {p.preview ? (
          lines.length ? <p className="look-outside__say" data-testid="invite-from">{lines.join(' ')}</p> : null
        ) : p.loading ? (
          <p className="look-outside__say" role="status">{t('signin.invite.loading')}</p>
        ) : p.failed ? (
          <p role="alert" className="look-notice look-state--error"><Icon name="circle-alert" />{t('signin.invite.previewFailed')}</p>
        ) : null}
      </div>
      {p.error ? <p role="alert" className="look-notice look-state--error"><Icon name="circle-alert" />{p.error === 'offline' ? t('signin.status.offline') : t('signin.status.failed')}</p> : null}
      {/* Still checking: no "Join" until the preview has confirmed the invite. */}
      <div className="look-acts">
        {p.failed ? <button type="button" className="look-button look-button--ink" onClick={p.onRetry}>{t('common.tryAgain')}</button>
          : p.preview ? <button type="button" className="look-button look-button--ink" data-testid="invite-join" onClick={p.onJoin}>{p.resume ? t('common.tryAgain') : t('signin.invite.cta')}</button> : null}
        {notNow}
      </div>
      {p.preview ? <div className="look-fine"><p data-testid="invite-adult-only">{t('signin.invite.adultOnly')}</p>{p.failed ? null : <p>{t('signin.invite.next')}</p>}</div> : null}
    </Outside>
  );
}

export type ProblemKind = 'unknown' | 'expired' | 'used' | 'member';

/** SI-3. One screen, variants; unknown, used and expired links from the preview all show the same "unknown" words. */
export function InviteProblemScreen({ kind, onBack }: { kind: ProblemKind; onBack: () => void }) {
  const { t } = useTranslation();
  const title = kind === 'expired' ? t('signin.problem.expired') : kind === 'used' ? t('signin.problem.used') : kind === 'member' ? t('signin.problem.member') : t('signin.problem.unknown');
  return (
    <Outside card={false}>
      <div data-testid="invite-problem">
        {/* "already a member" is not a failure: it can arrive right after set-up (design section 171) */}
        {kind === 'member' ? null : <Icon name="circle-alert" />}
        <PageTitle className={kind === 'member' ? 'look-line look-line--small' : 'look-line look-line--small page-title-error'}>{title}</PageTitle>
        <p>{kind === 'member' ? t('signin.problem.memberNote') : t('signin.problem.ask')}</p>
        {kind === 'used' ? <p data-testid="invite-problem-joined">{t('signin.problem.usedJoined')}</p> : null}
      </div>
      <button type="button" className="look-button look-button--ink" onClick={onBack}>{t('common.back')}</button>
    </Outside>
  );
}
