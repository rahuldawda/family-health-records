import { useTranslation } from 'react-i18next';
import { roleNameKey, type RoleWord } from '@fhr/ui';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';

export interface OpenInvite { id: string; role: RoleWord; forName: string | null; expiresOn: string; status: 'open' | 'refused_under_18' }

/** SI-9 Open invites (read-only; no cancel). A refused under-18 invite shows the reason and nothing about the person. */
export function OpenInvitesScreen(o: { invites: OpenInvite[]; onAddPerson: () => void; onBack?: () => void; /** The person arrives because an invite's answer, with its link, never came. */ linkLost?: boolean; onInvite?: () => void; online?: boolean }) {
  const { invites, onAddPerson } = o;
  const { t } = useTranslation();
  return (
    <main className="page">
      {o.onBack ? <button type="button" className="btn btn-text btn-back" onClick={o.onBack}>{t('common.back')}</button> : null}
      <PageTitle>{t('signin.open.title')}</PageTitle>
      {o.linkLost ? (
        <>
          <p className="banner" role="status" data-testid="invites-link-lost">{t('signin.open.linkLost')}</p>
          <button type="button" className="btn btn-primary" data-testid="invites-new" disabled={o.online === false} onClick={() => o.onInvite?.()}>{t('family.list.invite')}</button>
          {o.online === false ? <p className="note">{t('family.needsConnection')}</p> : null}
        </>
      ) : null}
      {invites.length === 0 ? <p className="note" data-testid="open-empty">{t('signin.open.empty')}</p> : null}
      <ul className="rows">
        {invites.map((i) => (
          <li key={i.id} className="person-row" data-testid={`open-invite-${i.id}`}>
            {i.status === 'refused_under_18' ? (
              <p className="error-text" data-testid={`open-under18-${i.id}`}>{t('signin.open.under18')}</p>
            ) : (
              <>
                <strong>{t(roleNameKey[i.role])}</strong> <span>{i.forName ?? t('signin.open.forNew')}</span> <span className="note">{t('signin.ready.expires', { date: formatDate(i.expiresOn) })}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {invites.some((i) => i.status === 'refused_under_18') ? <button type="button" className="row-link" data-testid="open-add-person" onClick={onAddPerson}>{t('family.list.add')}</button> : null}
    </main>
  );
}
