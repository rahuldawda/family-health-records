import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REVIEW_CONFIG, log, openingStep, padHighlight } from '@fhr/core';
import { PageImage, type PageHighlight } from '../../pages/PageImage.tsx';
import { Icon } from '../parts.tsx';
import type { Pictures, WholePage } from '../pictures.ts';

const STEPS = REVIEW_CONFIG.zoomSteps;
const TICK = 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';
type Box = { x: number; y: number; w: number; h: number };

/**
 * One page of the report with Bigger and Smaller. `row`: the frame, brought to the middle of the picture. `inApp`: rows that are in the app, each with a tick beside it. `onRow`: pressing a row frames it. With
 * `onPage`, Previous and Next go through the report.
 */
export function PagePicture(p: {
  id: string; pictures: Pictures; documentId: string; pageNo: number; pages: number | null; alt: string;
  row: Box | null; inApp?: readonly Box[]; onRow?: (box: Box | null) => void; onPage?: (pageNo: number) => void;
}) {
  const { t } = useTranslation();
  const [retry, setRetry] = useState(0);
  const [made, setMade] = useState<{ key: string; page: WholePage | null } | null>(null);
  const [step, setStep] = useState(0);
  const key = `${p.pageNo}:${retry}`;
  const box = useRef<HTMLDivElement>(null);
  const { pictures, documentId, pageNo } = p;
  useEffect(() => {
    let live = true;
    pictures.wholePage(documentId, pageNo, null).then((page) => { if (live) setMade({ key, page }); }, () => { log('review_crop_failed'); if (live) setMade({ key, page: null }); });
    return () => { live = false; };
  }, [pictures, documentId, pageNo, key]);
  const page = made?.key === key ? made.page : undefined;
  const total = page?.pageCount ?? p.pages;
  const row = p.row ? padHighlight(p.row, 0.3, 0.005) : null;
  const show = () => {
    const b = box.current; const mark = b?.querySelector<HTMLElement>('[data-testid="page-highlight"]');
    if (!b || !mark || !b.scrollTo) return;
    const a = b.getBoundingClientRect(); const r = mark.getBoundingClientRect();
    b.scrollTo({ top: b.scrollTop + r.top - a.top - (b.clientHeight - r.height) / 2, left: b.scrollLeft + r.left - a.left - Math.max(8, (b.clientWidth - r.width) / 2) });
  };
  // opens at the first size at which the row can be read, as in "Check this value"
  const opened = useRef('');
  const loaded = () => {
    const b = box.current; const img = b?.querySelector('img');
    if (b && img?.naturalWidth && p.row && opened.current !== key && !p.onRow) { opened.current = key; setStep(openingStep(b.clientWidth * (img.naturalHeight / img.naturalWidth) * p.row.h, STEPS)); }
    show();
  };
  useEffect(() => { if (!p.onRow) show(); }, [step, page, p.row?.y]); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (e: React.MouseEvent<HTMLDivElement>) => {
    const img = box.current?.querySelector('img')?.getBoundingClientRect();
    if (!p.onRow || !img || img.width === 0) return;
    void pictures.rowAt(documentId, pageNo, (e.clientX - img.left) / img.width, (e.clientY - img.top) / img.height).then(p.onRow, () => undefined);
  };
  const btn = 'btn btn-outlined check-btn';
  const go = (n: number) => { setStep(0); p.onPage?.(n); };
  return (
    <div className="check-page-block">
      <div ref={box} className="check-page" data-testid={p.id} role="region" tabIndex={0} aria-label={t('review.page.region', { n: pageNo, total: total ?? pageNo })} onLoadCapture={loaded} onClick={press}>
        {page === undefined ? <p role="status" data-testid={`${p.id}-loading`}>{t('review.crop.loading')}</p> : null}
        {page === null ? (
          <div className="check-strip--failed">
            <p role="status" data-testid={`${p.id}-failed`}>{t('checkAll.pictureFailed')}</p>
            <button type="button" className={btn} data-testid={`${p.id}-retry`} onClick={() => setRetry((n) => n + 1)}>{t('common.tryAgain')}</button>
          </div>
        ) : null}
        {page ? (
          <div className="check-page-sheet" style={{ width: `${(STEPS[step] ?? 1) * 100}%` }}>
            <PageImage eager src={page.src} alt={p.alt} highlight={row as PageHighlight | null} />
            {(p.inApp ?? []).map((b) => <span key={`${b.x} ${b.y}`} className="check-page-tick" data-testid={`${p.id}-tick`} aria-hidden="true" style={{ left: `${b.x * 100}%`, top: `${(b.y + b.h / 2) * 100}%` }}><Icon d={TICK} /></span>)}
          </div>
        ) : null}
      </div>
      {page ? (
        <div className="check-page-buttons">
          <button type="button" className={btn} data-testid={`${p.id}-bigger`} aria-disabled={step >= STEPS.length - 1 || undefined} onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>{t('review.crop.bigger')}</button>
          <button type="button" className={btn} data-testid={`${p.id}-smaller`} aria-disabled={step <= 0 || undefined} onClick={() => setStep((s) => Math.max(0, s - 1))}>{t('review.crop.smaller')}</button>
          {p.onPage && total !== null && total > 1 ? (
            <>
              <button type="button" className={btn} data-testid={`${p.id}-prev`} aria-disabled={pageNo <= 1 || undefined} onClick={() => { if (pageNo > 1) go(pageNo - 1); }}>{t('checkAll.previous')}</button>
              <button type="button" className={btn} data-testid={`${p.id}-next`} aria-disabled={pageNo >= total || undefined} onClick={() => { if (pageNo < total) go(pageNo + 1); }}>{t('checkAll.next')}</button>
            </>
          ) : null}
          {total !== null ? <span className="note" role="status" data-testid={`${p.id}-number`}>{t('checkAll.pageOf', { n: pageNo, total })}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
