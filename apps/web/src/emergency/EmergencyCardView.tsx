import { useTranslation } from 'react-i18next';
import { callUrl, type EmergencyCardInput } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';

export interface EmergencyCardViewProps {
  name: string; age: number | null; look: 'standard' | 'calm'; entry: 'direct' | 'list';
  card: EmergencyCardInput | null; updatedAt: string | null; status: 'online' | 'loading' | 'failed' | 'offline';
  /** The last save from a form that has been left failed, or got no answer. */
  saveProblem?: 'failed' | 'unsure' | 'changed';
  canEdit: boolean; ownerName?: string;
  onEdit?: () => void; onRetry?: () => void; onBack?: () => void;
}

/** EC-2 the emergency card on the web (STORY-051 AC4, AC5). Online only: nothing of it is stored in the browser, and offline it says the card needs a connection and shows no card text at all. The phone is selectable text,
 *  and "Call <name>" is a tel: link of digits and plus only (security R7.3). Order: name, "Last updated", blood group, allergies, conditions, medicines, the contact, the call link, "Edit card", the disclaimer. */
export function EmergencyCardView(p: EmergencyCardViewProps) {
  const { t } = useTranslation();
  const notRecorded = t('emergency.notRecorded');
  if (p.status === 'offline') {
    return (
      <main className="page">
        {p.onBack ? <button type="button" className="btn btn-text btn-back" data-testid="ec-back" onClick={p.onBack}>{t('common.back')}</button> : null}
        <PageTitle className="page-title page-title--long">{t('emergency.whoseTitle')}</PageTitle>
        <p data-testid="ec-offline-web" role="status">{t('emergency.webOffline')}</p>
      </main>
    );
  }
  const card = p.status === 'online' ? p.card : null;
  const who = card?.contact ?? { name: '', relationship: '', phone: '' };
  const url = card?.contact.phone ? callUrl(card.contact.phone) : null;
  // one condition for the button and for the words that name it
  const showEdit = p.canEdit && p.look === 'standard' && !!card;
  const one = (heading: string, id: string, value: string, big = false, sub = false) => (
    <section>{sub ? <h3 className="ec-label">{heading}</h3> : <h2 className="ec-label">{heading}</h2>}<p className={big && value !== '' ? 'ec-value' : undefined} data-testid={id}>{value === '' ? notRecorded : value}</p></section>
  );
  const list = (heading: string, id: string, items: string[]) => (
    <section><h2 className="ec-label">{heading}</h2>{items.length === 0 ? <p data-testid={id}>{notRecorded}</p> : <ul data-testid={id} className="ec-items" style={{ listStyle: 'none', padding: 0 }}>{items.map((x, n) => <li key={`${n}-${x}`}>{x}</li>)}</ul>}</section>
  );
  return (
    <main className={p.look === 'calm' ? 'page ec-card--calm' : 'page'} data-testid="ec-card" data-entry={p.entry}>
      {p.onBack ? <button type="button" className="btn btn-text btn-back" data-testid="ec-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId="ec-title" docTitle={t('emergency.whoseTitle')}>{p.name}</PageTitle>
      {p.age !== null ? <p className="note">{t('family.list.age', { age: p.age })}</p> : null}
      {card && p.updatedAt ? <p className="note" data-testid="ec-last-updated">{t('emergency.lastUpdated', { date: formatDate(p.updatedAt) })}</p> : null}
      {p.saveProblem && p.look === 'standard' ? <p className="note" role="status" data-testid="ec-save-problem">{p.saveProblem === 'changed' ? (showEdit ? t('emergency.saveChangedOnCard') : t('emergency.saveChangedNoEdit')) : p.saveProblem === 'failed' ? (showEdit ? t('emergency.saveFailedOnCard') : t('emergency.saveFailedNoEdit')) : (showEdit ? t('emergency.saveUnsureOnCard') : t('emergency.saveUnsureNoEdit'))}</p> : null}
      {p.status === 'loading' ? <p role="status">{t('common.loading')}</p> : null}
      {p.status === 'failed' ? <div><p role="alert">{t('common.loadFailed')}</p>{p.onRetry ? <button type="button" className="btn btn-primary" data-testid="ec-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button> : null}</div> : null}
      {p.status === 'online' && !card ? <p data-testid="ec-empty">{p.look === 'calm' ? (p.ownerName ? t('emergency.emptyCalm', { name: p.ownerName }) : t('emergency.emptyCalmNoName')) : t('emergency.empty')}</p> : null}
      {p.canEdit && p.look === 'standard' && p.status === 'online' && !card ? <button type="button" className="btn btn-primary ec-button" data-testid="ec-add" onClick={p.onEdit}>{t('emergency.addCard')}</button> : null}
      {card ? (
        <>
          {one(t('emergency.bloodGroup'), 'ec-blood-group', card.bloodGroup ?? '', true)}
          {list(t('emergency.allergies'), 'ec-allergies', card.allergies)}
          {list(t('emergency.conditions'), 'ec-conditions', card.conditions)}
          {list(t('emergency.medicines'), 'ec-medicines', card.medicines)}
          <h2 className="ec-label" data-testid="ec-contact">{t('emergency.contactHeading')}</h2>
          {/* "Ravi, son" and the number need no label to be understood, so their labels are for screen readers; a part that is missing keeps its label beside "Not recorded" */}
          {who.name || who.relationship ? (
            <p className="ec-who and-list">
              {who.name ? <span><span className="visually-hidden">{t('emergency.contactName')} </span><span data-testid="ec-contact-name">{who.name}</span></span> : null}
              {who.relationship ? <span><span className="visually-hidden">{t('emergency.relationship')} </span><span data-testid="ec-contact-relationship">{who.relationship}</span></span> : null}
            </p>
          ) : null}
          {who.name ? null : one(t('emergency.contactName'), 'ec-contact-name', '', false, true)}
          {who.relationship ? null : one(t('emergency.relationship'), 'ec-contact-relationship', '', false, true)}
          {who.phone ? <p><span className="visually-hidden">{t('emergency.phone')} </span>{url ? <a data-testid="ec-contact-phone" href={url}>{who.phone}</a> : <span data-testid="ec-contact-phone">{who.phone}</span>}</p> : one(t('emergency.phone'), 'ec-contact-phone', '', false, true)}
          {url ? (
            <a className={p.look === 'calm' ? 'btn btn-primary ec-call ec-call--calm' : 'btn btn-primary ec-call'} data-testid="ec-call" href={url}
              aria-label={card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : t('emergency.call', { name: card.contact.name })}>
              {t('emergency.call', { name: card.contact.name })}
            </a>
          ) : null}
          {showEdit ? <button type="button" className="btn btn-outlined ec-button" data-testid="ec-edit" aria-label={t('emergency.edit')} onClick={p.onEdit}><span className="ec-pencil" aria-hidden="true" />{t('emergency.editShort')}</button> : null}
        </>
      ) : null}
      <DisclaimerFooter mode={p.look} />
    </main>
  );
}
