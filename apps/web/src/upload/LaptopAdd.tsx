import { useRef, type ChangeEvent, type DragEventHandler } from 'react';
import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import { Icon } from '../look/Icon.tsx';
import { PageTop } from '../look/PageTop.tsx';
import { FILES, PHOTOS } from './UploadDialog.tsx';

/** UP-1 on a laptop (STORY-133; components.md section 9): a page with one place to drop a file, and the two ways to choose one. Escape leaves it, as it closes the dialog of a phone. */
export function LaptopAdd(p: { onFile: (file: File) => void; onClose: () => void; over: boolean; notice: string | null; drop: { onDragOver: DragEventHandler; onDragLeave: DragEventHandler; onDrop: DragEventHandler } }) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null); // the one real file input
  const choose = (accept: string) => { const i = file.current; if (!i) return; i.accept = accept; i.click(); };
  const onChange = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) p.onFile(f); };
  return (
    <div className="no-box" data-testid="upload-dialog" onKeyDown={(e) => { if (e.key === 'Escape') p.onClose(); }}>
      <PageTop heading={<PageTitle testId="upload-dialog-title" className="look-top__title">{t('upload.chooseTitle')}</PageTitle>} />
      <main className="look-page">
        <section className={p.over ? 'look-drop look-drop--over' : 'look-drop'} data-testid="upload-dropzone" aria-label={t('upload.dropRegion')} {...p.drop}>
          <Icon name="upload" />
          <p className="look-drop__say">{t('upload.dropText')}</p>
          <button type="button" className="look-button look-button--fill" data-testid="upload-choose-file" onClick={() => choose(FILES)}>{t('upload.chooseFile')}</button>
          <button type="button" className="look-button look-button--text" data-testid="upload-choose-photos" onClick={() => choose(PHOTOS)}>{t('upload.choosePhotos')}</button>
          <p className="look-note">{t('look.add.hint')}</p>
          <p role="status" className="look-drop__notice">{p.notice}</p>
        </section>
        <p><button type="button" className="look-button look-button--text look-button--start" data-testid="upload-dialog-close" onClick={p.onClose}>{t('upload.cancel')}</button></p>
      </main>
      <input ref={file} type="file" className="visually-hidden" data-testid="upload-file-input" accept={FILES} tabIndex={-1} aria-hidden="true" onChange={onChange} />
    </div>
  );
}
