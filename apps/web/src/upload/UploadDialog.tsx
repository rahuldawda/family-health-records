import { useEffect, useRef, type ChangeEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface UploadDialogProps {
  look?: 'standard' | 'calm';
  onFile: (file: File) => void;
  onClose: () => void;
  /** The place to drop a file on, where the page has none (on a laptop). */
  drop?: ReactNode;
}
const FILES = 'application/pdf,image/jpeg,image/png,image/webp';
const PHOTOS = 'image/jpeg,image/png,image/webp';

/** UP-1 Add a report: a native modal dialog with the two rows (Choose a file, Choose photos). Escape closes it and focus goes back to the button that opened it. */
export function UploadDialog(p: UploadDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null); // the one real file input: the rows open it with the right types, a test sets files on it
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    // first focus is the first row (W-3), never the hidden file input
    d.querySelector<HTMLElement>('[data-testid="upload-choose-file"]')?.focus();
    return () => { if (d.open) d.close(); };
  }, []);
  const choose = (accept: string) => { const i = file.current; if (!i) return; i.accept = accept; i.click(); };
  const onChange = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) p.onFile(f); };
  const calm = p.look === 'calm';
  return (
    <dialog ref={ref} className="upload-dialog" data-testid="upload-dialog" aria-labelledby="upload-dialog-title" onCancel={(e) => { if (e.target !== e.currentTarget) return; /* the file input's own cancel event bubbles up here: only the dialog's Escape closes it */ e.preventDefault(); p.onClose(); }}>
      <h2 id="upload-dialog-title">{t('upload.chooseTitle')}</h2>
      {p.drop}
      <ul className="upload-rows">
        <li><button type="button" className="upload-row upload-row-main" data-testid="upload-choose-file" autoFocus onClick={() => choose(FILES)}><strong>{t('upload.chooseFile')}</strong><span className="note">{t('upload.chooseHint')}</span></button></li>
        <li><button type="button" className="upload-row" data-testid="upload-choose-photos" onClick={() => choose(PHOTOS)}><strong>{t('upload.choosePhotos')}</strong><span className="note">{t('upload.choosePhotosHint')}</span></button></li>
      </ul>
      <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="upload-dialog-close" onClick={p.onClose}>{t('upload.cancel')}</button>
      <input ref={file} type="file" className="visually-hidden" data-testid="upload-file-input" accept={FILES} tabIndex={-1} aria-hidden="true" onChange={onChange} />
    </dialog>
  );
}
