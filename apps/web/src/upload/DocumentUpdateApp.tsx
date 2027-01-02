import { InfoSign } from '../look/InfoSign.tsx';
import { useTranslation } from 'react-i18next';

/** STORY-057 AC5 on the web: shown in place of a stored report whose version this build cannot read. Not an error: nothing is wrong with the report. On the web a reload is the update. */
export function DocumentUpdateApp({ onBack, look }: { onBack: () => void; look?: 'standard' | 'calm' }) {
  const { t } = useTranslation();
  const calm = look === 'calm';
  return (
    <section className="document-update">
      <p className="upload-line" data-testid="document-update-app"><InfoSign />{t('document.updateAppWeb')}</p>
      <button type="button" className={calm ? 'btn btn-primary upload-save upload-save--calm' : 'btn btn-primary upload-save'} data-testid="document-reload" onClick={() => window.location.reload()}>{t('document.reload')}</button>
      <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="document-back" onClick={onBack}>{t('common.back')}</button>
    </section>
  );
}
