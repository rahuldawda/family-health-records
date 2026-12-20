import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** "Have an invite?" block: a pasted link is read in the page; the token goes nowhere until the preview call. */
export function InviteLinkField({ onUseInviteLink }: { onUseInviteLink: (value: string) => boolean | void }) {
  const { t } = useTranslation();
  const id = useId();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <section className="block" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="block-title">{t('signin.paste.title')}</h2>
      <p>{t('signin.paste.body')}</p>
      <label htmlFor={`${id}-in`} className="field-label">{t('signin.paste.label')}</label>
      <input
        id={`${id}-in`} className="field" type="text" inputMode="url" autoComplete="off" spellCheck={false} data-testid="invite-link-input"
        value={value} aria-invalid={invalid} aria-describedby={invalid ? `${id}-err` : undefined}
        onChange={(e) => { setValue(e.target.value); setInvalid(false); }}
      />
      {invalid ? <p id={`${id}-err`} role="alert" className="error-text" data-testid="invite-link-error">{t('signin.paste.invalid')}</p> : null}
      <button type="button" className="btn btn-outlined" data-testid="invite-link-use" onClick={() => setInvalid(onUseInviteLink(value) === false)}>{t('signin.paste.cta')}</button>
      <p className="note">{t('signin.paste.none')}</p>
    </section>
  );
}
