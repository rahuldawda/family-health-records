import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

export type RefusedReason = string;
export interface UploadRefusedProps { reason: RefusedReason; limitMb?: number; sizeMb?: number; look?: 'standard' | 'calm'; onChooseAnother: () => void; onCancel: () => void }

/** A refused file (SR-40, STORY-001 AC4, TL-7): one fixed message per reason, never the reason code, never the file. The title takes focus; the words are in a `role="alert"`. */
export function UploadRefused(p: UploadRefusedProps) {
  const { t } = useTranslation();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const bodies: Record<string, string> = {
    encrypted: t('upload.refused.encrypted'), unreadable: t('upload.refused.unreadable'), too_many_pages: t('upload.refused.too_many_pages'), too_many_objects: t('upload.refused.too_many_objects'),
    too_large: t('upload.refused.too_large'), timeout: t('upload.refused.timeout'), verification_failed: t('upload.refused.verification_failed'), bad_pages: t('upload.refused.bad_pages'),
    unsupported_type: t('upload.unsupportedType'), heic: t('upload.heic'), folder: t('upload.folder'),
  };
  const large = p.reason === 'too_large';
  const body = large ? (typeof p.limitMb === 'number' && typeof p.sizeMb === 'number' ? t('upload.tooLargeBody', { limit: p.limitMb, size: p.sizeMb }) : t('upload.tooLargeBodyNoLimit')) : Object.hasOwn(bodies, p.reason) ? bodies[p.reason]! : t('upload.refused.cannotOpen');
  const calm = p.look === 'calm';
  const content = (
    <>
      <div className="upload-refused-head"><span aria-hidden="true" className="upload-error-mark">{t('common.iconError')}</span><h2 ref={title} tabIndex={-1} className="upload-refused-title" data-testid="upload-refused" data-reason={Object.hasOwn(bodies, p.reason) ? p.reason : 'unreadable'}>{large ? t('upload.tooLargeTitle') : t('upload.refusedTitle')}</h2></div>
      <p data-testid="upload-refused-body">{body}</p>
    </>
  );
  return (
    <main className="page upload-page">
      <div role="alert">{large ? <div data-testid="upload-too-large">{content}</div> : content}</div>
      <button type="button" className={calm ? 'btn btn-primary upload-choose-another upload-save--calm' : 'btn btn-primary upload-choose-another'} data-testid="upload-choose-another" onClick={p.onChooseAnother}>{t('upload.chooseAnother')}</button>
      <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="upload-cancel" onClick={p.onCancel}>{t('upload.cancel')}</button>
    </main>
  );
}
