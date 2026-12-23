import { useTranslation } from 'react-i18next';

const INFO = 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z';

/** STORY-114 AC1 and AC15: the one plain line that says who can remove a value or a report that does not belong here. No button, no link; the name is the build's contact name, if any. */
export function RemoveLine({ about }: { about: 'value' | 'report' }) {
  const { t } = useTranslation();
  const name = (import.meta.env.VITE_PRIVACY_CONTACT_NAME as string | undefined)?.trim();
  const words = about === 'value'
    ? (name ? t('changes.removeAskNamed', { name }) : t('changes.removeAsk'))
    : (name ? t('changes.reportRemoveAskNamed', { name }) : t('changes.reportRemoveAsk'));
  return (
    <p className="remove-ask" data-testid={about === 'value' ? 'value-remove-ask' : 'report-remove-ask'}>
      <svg className="remove-ask-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={INFO} fill="currentColor" /></svg>
      <span>{words}</span>
    </p>
  );
}
