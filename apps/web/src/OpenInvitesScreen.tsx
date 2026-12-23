import { useTranslation } from 'react-i18next';
import { roleNameKey, type RoleWord } from '@fhr/ui';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';

export interface OpenInvite { id: string; role: RoleWord; forName: string | null; expiresOn: string; status: 'open' | 'refused_under_18' }

/** SI-9 Open invites (read-only; no cancel). A refused under-18 invite shows the reason and nothing about the person. */
export function OpenInvitesScreen(o: { invites: OpenInvite[]; /** Set while there is no answer to show: no list and no "No open invites". */ status?: 'loading' | 'failed' | 'offline'; onAddPerson: () => void; onBack?: () => void }) {
  const { invites, onAddPerson } = o;
  const { t } = useTranslation();
  return (
    <main className="page">
      {o.onBack ? <button type="button" className="btn btn-text btn-back" onClick={o.onBack}>{t('common.back')}</button> : null}
      <PageTitle>{t('signin.open.title')}</PageTitle>
      {o.status === 'loading' ? <p role="status">{t('family.loading')}</p> : null}
      {o.status === 'failed' || o.status === 'offline' ? <p className="banner banner-error" role="alert">{t(o.status === 'offline' ? 'family.needsConnection' : 'family.loadFailed')}</p> : null}
      {!o.status && invites.length === 0 ? <p className="note" data-testid="open-empty">{t('signin.open.empty')}</p> : null}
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
