import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../look/Icon.tsx';
import { PageImage } from '../pages/PageImage.tsx';
import { createPictures, type Pictures } from '../review/pictures.ts';
import { reviewApi } from '../review/api.ts';

/**
 * The file beside the fields while it is checked before saving (STORY-133; components.md section 9): the pages of the copy that will be stored, drawn on this device and never sent for it. It helps the
 * eye only: when a page can't be drawn it says so, and the report can be saved as before.
 */
export function FilePaper({ bytes, pages }: { bytes: Uint8Array; pages: number }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [drawn, setDrawn] = useState<{ page: number; src: string | null } | null>(null);
  const held = useRef<Pictures | null>(null);
  useEffect(() => { const x = createPictures(reviewApi, async () => null, bytes); held.current = x; return () => { held.current = null; x.dispose(); }; }, [bytes]);
  useEffect(() => {
    let live = true;
    held.current?.wholePage('file', page, null).then((w) => { if (live) setDrawn({ page, src: w.src }); }, () => { if (live) setDrawn({ page, src: null }); });
    return () => { live = false; };
  }, [bytes, page]);
  const now = drawn?.page === page ? drawn : null;
  const turn = (by: 1 | -1, label: string, icon: 'chevron-left' | 'chevron-right', testId: string) => {
    const off = page + by < 1 || page + by > pages;
    return <button type="button" className="look-back look-paper__turn" data-testid={testId} aria-label={label} aria-disabled={off || undefined} onClick={() => { if (!off) setPage(page + by); }}><Icon name={icon} /></button>;
  };
  return (
    <div className="look-paper" data-testid="upload-paper">
      {pages > 1 ? (
        <div className="look-paper__pages">
          {turn(-1, t('review.page.prev'), 'chevron-left', 'upload-paper-prev')}
          <span role="status" data-testid="upload-paper-page">{t('look.report.pageOf', { n: page, total: pages })}</span>
          {turn(1, t('review.page.next'), 'chevron-right', 'upload-paper-next')}
        </div>
      ) : null}
      <div className="look-paper__sheet">
        {now?.src ? <PageImage src={now.src} alt={t('look.add.page', { n: page })} eager /> : <div className="look-paper__none" role="status" data-testid="upload-paper-state"><p>{now ? t('upload.pageUnavailable') : t('reports.page.loading')}</p></div>}
      </div>
    </div>
  );
}
