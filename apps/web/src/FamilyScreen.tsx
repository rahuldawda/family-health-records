import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { RowChevron } from './RowChevron.tsx';

export type FamilyRole = 'owner' | 'caregiver' | 'member' | 'viewer';
export interface FamilyPerson { id: string; name: string; age: number; isYou?: boolean; hasSignIn: boolean; waiting?: boolean; withdrawn?: boolean }

export interface FamilyScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  role: FamilyRole;
  /** Exactly what the server returned. The screen never filters or adds (STORY-058). */
  people: FamilyPerson[];
  /** How many ask to leave; the row is there from 1 on. 'unknown': they could not be read. Then the row is there without a number, so the owner can look, and its page offers "Try again". */
  leaveRequests?: number | 'unknown';
  /** The owner declined this person's last request to leave (STORY-068 AC7): said once on this page, until they ask again. */
  leaveDeclined?: boolean;
  online?: boolean;
  onOpenPerson: (id: string) => void;
  onApprove: (id: string) => void;
  onAdd: () => void;
  onInvite: () => void;
  onRoles: () => void;
  onRequests: () => void;
  onLeave: () => void;
}

/** FS-2 Family (STORY-058, STORY-062, STORY-092 AC7). Controls the role may not use are not rendered. */
export function FamilyScreen(p: FamilyScreenProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const people = [...p.people.filter((x) => x.isYou), ...p.people.filter((x) => !x.isYou)];
  const owner = p.role === 'owner';
  const canAdd = owner || p.role === 'caregiver';
  // A control that changes something is disabled offline; the reason is said once, under the list.
  const act = (fn: () => void) => () => { if (online) fn(); };

  return (
    <main className="page">
      {p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId="family-title">{t('family.list.title')}</PageTitle>
      {p.leaveDeclined ? <p className="banner" role="status" data-testid="leave-declined">{t('family.leave.declined')}</p> : null}
      {people.length === 1 ? <p className="note" data-testid="family-empty">{t('family.list.empty')}</p> : null}
      <ul className="rows">
        {people.map((x) => {
          const approve = owner && x.waiting === true;
          return (
            <li key={x.id}>
              <button type="button" className="person-row" data-testid={approve ? `family-approve-${x.id}` : `family-person-${x.id}`} onClick={() => (approve ? p.onApprove(x.id) : p.onOpenPerson(x.id))}>
                <strong>{x.name}</strong>{x.isYou ? <> {t('family.list.you')}</> : null}
                <span className="note"> {t('family.list.age', { age: x.age })}</span>
                <br />
                {x.hasSignIn ? null : <span className="chip">{t('family.list.noPhone')}</span>}
                {x.withdrawn ? <span className="chip" data-testid={`family-withdrawn-${x.id}`}>{t('family.withdraw.chip')}</span> : null}
                {x.waiting ? <span className="chip" data-testid={`family-waiting-${x.id}`}>{t('family.list.waiting')}</span> : null}
                <RowChevron />
              </button>
            </li>
          );
        })}
      </ul>
      {owner ? (
        <ul className="rows">
          <li><button type="button" className="row row-button" data-testid="family-invite" aria-disabled={!online} onClick={act(p.onInvite)}>{t('family.list.invite')}<RowChevron /></button></li>
          <li><button type="button" className="row row-button" data-testid="family-roles" onClick={p.onRoles}>{t('family.list.roles')}<RowChevron /></button></li>
          {p.leaveRequests ? <li><button type="button" className="row row-button" data-testid="family-requests" onClick={p.onRequests}>{p.leaveRequests === 'unknown' ? t('family.list.leaveRequests.label') : t('family.list.leaveRequests.withCount', { n: p.leaveRequests })}<RowChevron /></button></li> : null}
        </ul>
      ) : null}
      {canAdd ? <button type="button" className="btn btn-primary" data-testid="family-add" aria-disabled={!online} onClick={act(p.onAdd)}>{t('family.list.add')}</button> : null}
      {!online && (owner || canAdd) ? <p className="note">{t('family.needsConnection')}</p> : null}
      {!owner ? <button type="button" className="btn btn-text" data-testid="family-leave" onClick={p.onLeave}>{t('family.list.leave.label')}</button> : null}
    </main>
  );
}
