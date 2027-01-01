import { useTranslation } from 'react-i18next';
import { callUrl, keepDose, type EmergencyCardInput } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';
import { Disclaimer } from '../look/Disclaimer.tsx';
import { Icon } from '../look/Icon.tsx';
import { PageTop } from '../look/PageTop.tsx';
import { LookCard, useCounted } from './LookCard.tsx';

export interface EmergencyCardViewProps {
  name: string; age: number | null; /** 'YYYY-MM-DD', on the card of the new look. */ born?: string | null; /** A wide window (STORY-133): the wide card with the rest beside it. */ laptop?: boolean; look: 'standard' | 'calm'; entry: 'direct' | 'list';
  card: EmergencyCardInput | null; updatedAt: string | null; status: 'online' | 'loading' | 'failed' | 'offline';
  /** The last save from a form that has been left failed, or got no answer. */
  saveProblem?: 'failed' | 'unsure' | 'changed';
  canEdit: boolean; ownerName?: string;
  onEdit?: () => void; onRetry?: () => void; onBack?: () => void;
}

/** EC-2 the emergency card on the web (STORY-051 AC4, AC5). Online only: nothing of it is stored in the browser, and offline it says the card needs a connection and shows no card text at all. The phone is selectable text,
 *  and "Call <name>" is a tel: link of digits and plus only (security R7.3). Order: name, "Last updated", blood group, allergies, conditions, medicines, the contact, the call link, "Edit card", the disclaimer. */
export function EmergencyCardView(p: EmergencyCardViewProps) {
  return p.look === 'standard' ? <StandardCard {...p} /> : <CalmCard {...p} />;
}

/** Calm keeps its page; only the card's surface is the look's (components.md section 8). Calm has no edit. */
function CalmCard(p: EmergencyCardViewProps) {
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
  const url = card?.contact.phone ? callUrl(card.contact.phone) : null;
  const one = (heading: string, id: string, value: string, big = false, sub = false) => (
    <section>{sub ? <h3 className="ec-label">{heading}</h3> : <h2 className="ec-label">{heading}</h2>}<p className={big && value !== '' ? 'ec-value' : undefined} data-testid={id}>{value === '' ? notRecorded : value}</p></section>
  );
  const list = (heading: string, id: string, items: string[]) => (
    <section><h2 className="ec-label">{heading}</h2>{items.length === 0 ? <p data-testid={id}>{notRecorded}</p> : <ul data-testid={id} className="ec-items" style={{ listStyle: 'none', padding: 0 }}>{items.map((x, n) => <li key={`${n}-${x}`}>{x}</li>)}</ul>}</section>
  );
  return (
    <main className="page ec-card--calm" data-testid="ec-card" data-entry={p.entry}>
      {p.onBack ? <button type="button" className="btn btn-text btn-back" data-testid="ec-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId="ec-title" docTitle={t('emergency.whoseTitle')}>{p.name}</PageTitle>
      {p.age !== null ? <p className="note">{t('family.list.age', { age: p.age })}</p> : null}
      {card && p.updatedAt ? <p className="note" data-testid="ec-last-updated">{t('emergency.lastUpdated', { date: formatDate(p.updatedAt) })}</p> : null}
      {p.status === 'loading' ? <p role="status">{t('common.loading')}</p> : null}
      {p.status === 'failed' ? <div><p role="alert">{t('common.loadFailed')}</p>{p.onRetry ? <button type="button" className="btn btn-primary" data-testid="ec-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button> : null}</div> : null}
      {p.status === 'online' && !card ? <p data-testid="ec-empty">{p.ownerName ? t('emergency.emptyCalm', { name: p.ownerName }) : t('emergency.emptyCalmNoName')}</p> : null}
      {card ? (
        <>
          <div className="ec-surface">
            {one(t('emergency.bloodGroup'), 'ec-blood-group', card.bloodGroup ?? '', true)}
            {list(t('emergency.allergies'), 'ec-allergies', card.allergies)}
            {list(t('emergency.conditions'), 'ec-conditions', card.conditions)}
            {list(t('emergency.medicines'), 'ec-medicines', card.medicines)}
            <h2 className="ec-label" data-testid="ec-contact">{t('emergency.contactLabel')}</h2>
            {one(t('emergency.contactName'), 'ec-contact-name', card.contact.name, false, true)}
            {one(t('emergency.relationship'), 'ec-contact-relationship', card.contact.relationship, false, true)}
            {one(t('emergency.phone'), 'ec-contact-phone', card.contact.phone, false, true)}
          </div>
          {url ? (
            <a className="btn btn-primary ec-call ec-call--calm" data-testid="ec-call" href={url}
              aria-label={card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : t('emergency.call', { name: card.contact.name })}>
              {t('emergency.call', { name: card.contact.name })}
            </a>
          ) : null}
          {url ? <p className="note" data-testid="ec-no-call">{t('emergency.noCall')}</p> : null}
        </>
      ) : null}
      <DisclaimerFooter mode="calm" />
    </main>
  );
}

/** The card of the new look (STORY-133; components.md section 6): the object itself, then conditions, medicines and the date. If a part can't be loaded, nothing of it is shown. */
function StandardCard(p: EmergencyCardViewProps) {
  const { t } = useTranslation();
  const counted = useCounted();
  const laptop = p.laptop ?? false;
  const title = t('emergency.whoseTitle');
  const card = p.status === 'online' ? p.card : null;
  const showEdit = p.canEdit && !!card;
  const url = card?.contact.phone ? callUrl(card.contact.phone) : null;
  const list = (heading: string, id: string, items: string[]) => (
    <section><h2 className="ec-k">{counted(heading, items)}</h2>{items.length === 0 ? <p data-testid={id}>{t('emergency.notRecorded')}</p> : <ul data-testid={id}>{items.map((x, n) => <li key={`${n}-${x}`}>{keepDose(x)}</li>)}</ul>}</section>
  );
  const edit = showEdit ? <button type="button" className="look-button look-button--text" data-testid="ec-edit" onClick={p.onEdit}><Icon name="pencil" />{t('emergency.edit')}</button> : null;
  const problem = p.saveProblem === 'changed' ? (showEdit ? t('emergency.saveChangedOnCard') : t('emergency.saveChangedNoEdit')) : p.saveProblem === 'failed' ? (showEdit ? t('emergency.saveFailedOnCard') : t('emergency.saveFailedNoEdit')) : (showEdit ? t('emergency.saveUnsureOnCard') : t('emergency.saveUnsureNoEdit'));
  const first = p.name.trim().split(/\s+/)[0] ?? '';
  return (
    <>
      <PageTop heading={<PageTitle testId="ec-page-title" docTitle={t('emergency.whoseTitle')} className="look-top__title look-top__title--plain">{title}</PageTitle>} onBack={p.onBack} backTestId="ec-back" actions={edit}>{!card && first !== '' ? <span className="look-top__note">{p.name}</span> : null}</PageTop>
      <main className={laptop ? 'look-page ec-page' : 'look-page ec-page ec-page--phone'} data-testid="ec-card" data-entry={p.entry}>
        {p.status === 'offline' ? <p className="look-state" data-testid="ec-offline-web" role="status"><Icon name="wifi-off" />{t('emergency.webOffline')}</p> : null}
        {p.saveProblem ? <p className="look-notice" role="status"><Icon name="circle-alert" /><span data-testid="ec-save-problem">{problem}</span></p> : null}
        {p.status === 'loading' ? <p role="status">{t('common.loading')}</p> : null}
        {p.status === 'failed' ? <div className="look-center"><p className="look-state look-state--error" role="alert"><Icon name="circle-alert" />{t('common.loadFailed')}</p>{p.onRetry ? <button type="button" className="look-button look-button--line" data-testid="ec-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button> : null}</div> : null}
        {p.status === 'online' && !card ? <div className="look-center"><p className="look-empty" data-testid="ec-empty">{t('emergency.empty')}</p>{p.canEdit ? <button type="button" className="look-button look-button--fill" data-testid="ec-add" onClick={p.onEdit}>{t('emergency.addCard')}</button> : null}</div> : null}
        {card ? (
          <div className="ec-layout">
            <LookCard name={p.name} born={p.born ?? null} card={card} laptop={laptop} />
            <div className="ec-aside">
              {list(t('emergency.conditions'), 'ec-conditions', card.conditions)}
              {list(t('emergency.medicines'), 'ec-medicines', card.medicines)}
              {p.updatedAt ? <p className="ec-updated" data-testid="ec-last-updated">{t('look.card.updated', { date: formatDate(p.updatedAt) })}</p> : null}
            </div>
          </div>
        ) : null}
        <Disclaimer />
        {card && url && !laptop ? <div className="look-dock"><a className="look-button look-button--fill" data-testid="ec-call" href={url} aria-label={card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : undefined}><Icon name="phone" />{t('emergency.call', { name: card.contact.name })}</a></div> : null}
      </main>
    </>
  );
}
