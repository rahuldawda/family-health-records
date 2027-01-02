import { useId, useState, type ClipboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionHeading } from './look/SectionHeading.tsx';

/** "Have an invite link?" block: a pasted link is read in the page; the token goes nowhere until the preview call. */
export function InviteLinkField({ onUseInviteLink, asked }: { onUseInviteLink: (value: string) => boolean | void; /** The screen has already said whom to ask for a link. */ asked?: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  // A text input removes line breaks from a pasted message, which in some browsers joins the next line to the link: they become spaces first.
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\r\n]/.test(text)) return;
    e.preventDefault();
    const start = e.currentTarget.selectionStart ?? value.length;
    setValue(value.slice(0, start) + text.replace(/[\r\n]+/g, ' ') + value.slice(e.currentTarget.selectionEnd ?? start));
    setInvalid(false);
  };
  return (
    <section className="block" aria-labelledby={`${id}-h`}>
      <SectionHeading id={`${id}-h`}>{t('signin.paste.title')}</SectionHeading>
      <p>{t('signin.paste.body')}</p>
      <label htmlFor={`${id}-in`} className="field-label">{t('signin.paste.label')}</label>
      <input
        id={`${id}-in`} className="field" type="text" inputMode="url" autoComplete="off" spellCheck={false} data-testid="invite-link-input"
        value={value} aria-invalid={invalid} aria-describedby={invalid ? `${id}-err` : undefined}
        onChange={(e) => { setValue(e.target.value); setInvalid(false); }} onPaste={paste}
      />
      {invalid ? <p id={`${id}-err`} role="alert" className="error-text" data-testid="invite-link-error">{t('signin.paste.invalid')}</p> : null}
      <button type="button" className="btn btn-outlined" data-testid="invite-link-use" onClick={() => setInvalid(onUseInviteLink(value) === false)}>{t('signin.paste.cta')}</button>
      {asked ? null : <p className="note">{t('signin.paste.none')}</p>}
    </section>
  );
}
