import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { fitStrip, type StripCut } from '@fhr/core';
import { Cut } from '../../pages/Cut.tsx';
import type { StripState } from './useStrips.ts';

/**
 * The smallest the paper's letters may be drawn, as text of this size, times the person's own text size (design section 3): 12 px is the smallest text of the app itself, 18 px that of Calm. What is smaller than the text a
 * person chose to read counts as not seen: such a row is in no group tick. And the size they are drawn at when there is room.
 */
const LEAST = { standard: 12, calm: 18 };
const MOST = { standard: 15, calm: 20 };
/** The white at either side of the print, as in check-all.css and look-check.css, and between two pieces. */
const SIDE = { standard: 12, calm: 8 };
const GAP = 8;

/** How the row's picture is drawn in a space of this width; `small`: it cannot be read there. */
export function stripFit(cut: StripCut, width: number, rem: number, calm: boolean, columns = false): ReturnType<typeof fitStrip> & { box: number; most: number } {
  const box = Math.max(40, width - 2 * (calm ? SIDE.calm : SIDE.standard) - 2); const text = rem / 16;
  const most = (calm ? MOST.calm : MOST.standard) * text;
  return { ...fitStrip(cut, box, (calm ? LEAST.calm : LEAST.standard) * text, most, columns ? GAP : undefined), box, most };
}

export interface StripProps {
  id: string; state: StripState | undefined; alt: string;
  /** The space for the picture, in pixels. */
  width: number;
  rem: number; calm: boolean;
  /** The name on its own line, and the numbers below it. */
  stacked: boolean;
  /** The heading printed above the row is shown over it; not when the row before has the same one over it. */
  headed: boolean;
  onOpen: (id: string) => void; onRetry: () => void;
}
/**
 * The row as the paper prints it, cut from the page and never redrawn: whole where its letters are then large enough, else in real pieces, the name first. A press opens the page at this row. Where the letters cannot be
 * made large enough each piece is as large as fits, with "Open the page", and the row is ticked on its own (CheckPage).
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
  const fit = stripFit(cut, p.width, p.rem, p.calm, !p.stacked);
  const { box, most } = fit;
  const pieces = fit.k === 'whole' ? [{ x: 0, w: cut.w }] : cut.pieces;
  const parts = pieces.map((c, i) => <Cut key={c.x} src={src} alt={i === 0 ? p.alt : ''} sheet={cut} x={c.x} w={c.w} y={cut.line.y} h={cut.line.h} scale={Math.min(fit.scale, box / c.w)} />);
  const top = heading && p.headed ? <span className="check-strip-line"><Cut src={heading.src} alt="" sheet={heading.cut} x={heading.cut.pieces[0]?.x ?? 0} w={heading.cut.pieces[0]?.w ?? heading.cut.w} y={heading.cut.line.y} h={heading.cut.line.h} scale={Math.min(most / heading.cut.letter, box / (heading.cut.pieces[0]?.w ?? heading.cut.w))} /></span> : null;
  return (
    <>
      <button type="button" className="check-strip" data-testid={`check-picture-${p.id}`} data-fit={fit.k} data-letter={fit.letter.toFixed(1)} data-width={p.width} onClick={() => p.onOpen(p.id)}>
        {top}
        {fit.k !== 'whole' && p.stacked ? <><span className="check-strip-line">{parts[0]}</span><span className="check-strip-line">{parts.slice(1)}</span></> : <span className="check-strip-line">{parts}</span>}
      </button>
      {fit.k === 'small' ? <button type="button" className="btn btn-outlined check-btn" data-testid={`check-open-page-${p.id}`} onClick={() => p.onOpen(p.id)}>{t('checkAll.openPage')}</button> : null}
    </>
  );
});
