import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { callUrl, contactLine, keepDose, type EmergencyCardInput } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';
import { Engraved } from '../look/Engraved.tsx';
import { Disclaimer } from '../look/Disclaimer.tsx';
import { Icon } from '../look/Icon.tsx';
import { PageTop } from '../look/PageTop.tsx';
import { LookCard, useBlood, useCounted } from './LookCard.tsx';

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

/** Calm (OD-068): the same card in the colours of the look, at Calm's text sizes, in one column that grows with its words. Calm has no edit. */
function CalmCard(p: EmergencyCardViewProps) {
  const { t } = useTranslation();
  const counted = useCounted();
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
  const title = <PageTitle testId="ec-title" docTitle={t('emergency.whoseTitle')}>{p.name}</PageTitle>;
  const list = (heading: string, id: string, items: string[]) => (
    <section className="ec-calm-part"><h2>{counted(heading, items)}</h2>{items.length === 0 ? <p data-testid={id}>{notRecorded}</p> : <ul data-testid={id}>{items.map((x, n) => <li key={`${n}-${x}`}>{keepDose(x)}</li>)}</ul>}</section>
  );
  return (
    <main className="page ec-card--calm" data-testid="ec-card" data-entry={p.entry}>
      {p.onBack ? <button type="button" className="btn btn-text btn-back" data-testid="ec-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      {card ? null : title}
      {p.status === 'loading' ? <p role="status">{t('common.loading')}</p> : null}
      {p.status === 'failed' ? <div><p role="alert">{t('common.loadFailed')}</p>{p.onRetry ? <button type="button" className="btn btn-primary" data-testid="ec-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button> : null}</div> : null}
      {p.status === 'online' && !card ? <p data-testid="ec-empty">{p.ownerName ? t('emergency.emptyCalm', { name: p.ownerName }) : t('emergency.emptyCalmNoName')}</p> : null}
      {card ? (
        <>
          <CalmObject name={p.name} born={p.born ?? null} card={card} title={title} />
          {card.contact.phone && callUrl(card.contact.phone) ? (
            <div className="ec-calm-dock">
              <a className="btn btn-primary ec-call ec-call--calm" data-testid="ec-call" href={callUrl(card.contact.phone)!}
                aria-label={card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : t('emergency.call', { name: card.contact.name })}>
                {t('emergency.call', { name: card.contact.name })}
              </a>
            </div>
          ) : null}
          {list(t('emergency.conditions'), 'ec-conditions', card.conditions)}
          {list(t('emergency.medicines'), 'ec-medicines', card.medicines)}
          {p.updatedAt ? <p className="note" data-testid="ec-last-updated">{t('emergency.lastUpdated', { date: formatDate(p.updatedAt) })}</p> : null}
        </>
      ) : null}
      <DisclaimerFooter mode="calm" />
    </main>
  );
}

/** The card itself in Calm: every part under the one before it, so that nothing is cut at any text size. */
function CalmObject({ name, born, card, title }: { name: string; born: string | null; card: EmergencyCardInput; title: ReactNode }) {
  const { t } = useTranslation();
  const counted = useCounted();
  const { drawn, words } = useBlood(card);
  const who = contactLine(card.contact);
  const notRecorded = t('emergency.notRecorded');
  return (
    <article className="ec-object ec-object--calm" data-testid="ec-object" aria-label={t('look.card.label', { name })}>
      {title}
      {born ? <p className="ec-calm-k" data-testid="ec-born">{t('look.card.born', { date: formatDate(born) })}</p> : null}
      <section>
        <h2 className="ec-calm-k">{t('emergency.bloodGroup')}</h2>
        <div className="ec-calm-blood"><Engraved width={272} height={272} cx={136} cy={136} r={134} kind="full" />{drawn}<p data-testid="ec-blood-group">{words}</p></div>
      </section>
      <section>
        <h2 className="ec-calm-k">{counted(t('emergency.allergies'), card.allergies)}</h2>
        {card.allergies.length === 0 ? <p data-testid="ec-allergies">{notRecorded}</p> : <ul className="ec-calm-strong" data-testid="ec-allergies">{card.allergies.map((x, n) => <li key={`${n}-${x}`}>{keepDose(x)}</li>)}</ul>}
      </section>
      <section>
        <h2 className="ec-calm-k" data-testid="ec-contact">{t('emergency.contactHeading')}</h2>
        <p data-testid="ec-contact-name">{who === '' ? notRecorded : who}</p>
        {who === '' && card.contact.phone === '' ? null : <p className="ec-calm-phone" data-testid="ec-contact-phone">{card.contact.phone === '' ? notRecorded : callUrl(card.contact.phone) ? <a href={callUrl(card.contact.phone)!}>{card.contact.phone}</a> : card.contact.phone}</p>}
      </section>
    </article>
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
  const edit = showEdit ? <button type="button" className="look-button look-button--text" data-testid="ec-edit" aria-label={t('emergency.edit')} onClick={p.onEdit}><Icon name="pencil" />{t('emergency.editShort')}</button> : null;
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
              {p.updatedAt ? <p className="ec-updated" data-testid="ec-last-updated">{t('emergency.lastUpdated', { date: formatDate(p.updatedAt) })}</p> : null}
            </div>
          </div>
        ) : null}
        <Disclaimer />
        {card && url && !laptop ? <div className="look-dock"><a className="look-button look-button--fill" data-testid="ec-call" href={url} aria-label={card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : undefined}><Icon name="phone" />{t('emergency.call', { name: card.contact.name })}</a></div> : null}
      </main>
    </>
  );
}
