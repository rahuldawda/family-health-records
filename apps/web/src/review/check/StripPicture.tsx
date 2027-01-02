import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { fitStrip } from '@fhr/core';
import { Cut } from '../../pages/Cut.tsx';
import type { StripState } from './useStrips.ts';

/** The smallest the paper's letters may look, as text of this size (design section 3), and the size they are drawn at when there is room. */
const LEAST = { standard: 12, calm: 18 };
const MOST = { standard: 15, calm: 20 };
const SIDE = 8;

export interface StripProps {
  id: string; state: StripState | undefined; alt: string;
  /** The space for the picture, in pixels. */
  width: number;
  rem: number; calm: boolean;
  /** The name on its own line, and the numbers below it. */
  stacked: boolean;
  onOpen: (id: string) => void; onRetry: () => void;
}
/**
 * The row as the paper prints it, cut from the page and never redrawn: whole where its letters are then large enough, else in real pieces, the name first. A press opens the page at this row. Where the letters cannot be
 * made large enough the row is shown small, with "Open the page".
 */
export const StripPicture = memo(function StripPicture(p: StripProps) {
  const { t } = useTranslation();
  if (p.state === undefined) return <p className="check-strip check-strip--loading" data-testid={`check-picture-loading-${p.id}`}>{t('review.crop.loading')}</p>;
  if (p.state === 'failed') {
    return (
      <div className="check-strip check-strip--failed" data-testid={`check-picture-failed-${p.id}`}>
        <p>{t('checkAll.pictureFailed')}</p>
        <button type="button" className="btn btn-outlined check-btn" data-testid={`check-picture-retry-${p.id}`} onClick={p.onRetry}>{t('common.tryAgain')}</button>
      </div>
    );
  }
  const { src, cut, heading } = p.state;
  const box = Math.max(40, p.width - 2 * SIDE - 2);
  const text = p.rem / 16;
  const least = (p.calm ? LEAST.calm : LEAST.standard) * text; const most = (p.calm ? MOST.calm : MOST.standard) * text;
  const fit = fitStrip(cut, box, least, most);
  const pieces = fit.k === 'pieces' ? cut.pieces : [{ x: 0, w: cut.w }];
  const parts = pieces.map((c, i) => <Cut key={c.x} src={src} alt={i === 0 ? p.alt : ''} sheet={cut} x={c.x} w={c.w} scale={Math.min(fit.scale, box / c.w)} />);
  const top = heading ? <span className="check-strip-line"><Cut src={heading.src} alt="" sheet={heading.cut} x={heading.cut.pieces[0]?.x ?? 0} w={heading.cut.pieces[0]?.w ?? heading.cut.w} scale={Math.min(most / heading.cut.letter, box / (heading.cut.pieces[0]?.w ?? heading.cut.w))} /></span> : null;
  return (
    <>
      <button type="button" className="check-strip" data-testid={`check-picture-${p.id}`} data-fit={fit.k} onClick={() => p.onOpen(p.id)}>
        {top}
        {fit.k === 'pieces' && p.stacked ? <><span className="check-strip-line">{parts[0]}</span><span className="check-strip-line">{parts.slice(1)}</span></> : <span className="check-strip-line">{parts}</span>}
      </button>
      {fit.k === 'small' ? <button type="button" className="btn btn-outlined check-btn" data-testid={`check-open-page-${p.id}`} onClick={() => p.onOpen(p.id)}>{t('checkAll.openPage')}</button> : null}
    </>
  );
});
