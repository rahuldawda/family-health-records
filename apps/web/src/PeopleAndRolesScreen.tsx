import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';
import { roleNameKey, type RoleWord } from '@fhr/ui';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { RowChevron } from './RowChevron.tsx';

export interface RoleMember { id: string; name: string; role: RoleWord; isYou?: boolean }

/** FS-7 People and roles (owner): members with a sign-in and their role. A row opens the role sheet; the owner's row has no control. */
export function PeopleAndRolesScreen(p: { members: RoleMember[]; onOpen: (id: string) => void; onTransfer: () => void; onBack?: () => void; /** A role change did not go through: "Nothing was changed. Try again." */ failed?: boolean }) {
  const { t } = useTranslation();
  const others = p.members.filter((m) => m.role !== 'owner');
  return (
    <main className="page">
      <PageHead onBack={p.onBack}><PageTitle testId="roles-title">{t('family.roles.title')}</PageTitle></PageHead>
      {p.failed ? <Notice kind="failed" live="alert" testId="roles-banner">{t('family.nothingChanged')}</Notice> : null}
      <ul className="rows">
        {p.members.filter((m) => m.role === 'owner').map((m) => (
          <li key={m.id} className="person-row" data-testid={`roles-owner-${m.id}`}>
            <span><strong>{m.name}</strong>{m.isYou ? <> {t('family.list.you')}</> : null}</span> <span className="note">{t(roleNameKey.owner)}</span>
          </li>
        ))}
        {others.map((m) => (
          <li key={m.id}>
            <button type="button" className="person-row" data-testid={`roles-member-${m.id}`} onClick={() => p.onOpen(m.id)}>
              <strong>{m.name}</strong> <span className="note">{t(roleNameKey[m.role])}</span>
              <RowChevron />
            </button>
          </li>
        ))}
      </ul>
      {others.length === 0 ? <p className="note" data-testid="roles-empty">{t('family.roles.empty')}</p> : null}
      <ul className="rows">
        <li><button type="button" className="row row-button" data-testid="roles-transfer" onClick={p.onTransfer}>{t('family.roles.transfer')}<RowChevron /></button></li>
      </ul>
    </main>
  );
}
