import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { privacyContact } from '@fhr/core';

/** STORY-109: the name and email of the person who runs the app, from the two public build values. The same block on the Privacy page and in Your privacy. */
export function PrivacyContact() {
  const { t } = useTranslation();
  const id = useId();
  const nameId = `${id}name`; const linkId = `${id}write`;
  const c = privacyContact(import.meta.env.VITE_PRIVACY_CONTACT_NAME, import.meta.env.VITE_PRIVACY_CONTACT_EMAIL);
  if (!c) return <p className="note" data-testid="privacy-contact-not-set">{t('common.contact.notSet')}</p>;
  return (
    <div data-testid="privacy-contact">
      <p><span id={nameId} data-testid="privacy-contact-name">{c.name}</span><br /><span data-testid="privacy-contact-email">{c.email}</span></p>
      {/* spoken as the words on the link and then the name, in every language */}
      <a className="btn btn-outlined btn-link" data-testid="privacy-contact-write" href={c.mailto} id={linkId} aria-labelledby={`${linkId} ${nameId}`}>{t('common.contact.write')}</a>
    </div>
  );
}
