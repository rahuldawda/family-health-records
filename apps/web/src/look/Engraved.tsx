import { useId } from 'react';
import { engraving, type Engraving } from './engraving.ts';

/** The rosette on a card: drawn twice, first dark and 0.8 to the lower right, then lit from the top left. Decoration, so it is hidden from screen readers. `cx`, `cy` and `r` in px of the box. */
export function Engraved({ width, height, cx, cy, r, kind }: { width: number; height: number; cx: number; cy: number; r: number; kind: Engraving }) {
  const id = useId();
  const d = engraving(kind);
  const place = (off: number) => `translate(${cx + off} ${cy + off}) scale(${Math.round((r / 200) * 10000) / 10000})`;
  return (
    <svg className="look-engraved" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="-140" y1="-140" x2="60" y2="60"><stop className="look-engraved__lit" offset="0" /><stop className="look-engraved__print" offset="1" /></linearGradient>
        <path id={id} d={d} vectorEffect="non-scaling-stroke" />
      </defs>
      <use href={`#${id}`} className="look-engraved__dark" transform={place(0.8)} />
      <use href={`#${id}`} stroke={`url(#${id}l)`} transform={place(0)} />
    </svg>
  );
}
