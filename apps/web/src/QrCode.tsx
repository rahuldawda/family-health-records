import { useMemo } from 'react';
import { darkRuns, qrMatrix } from '@fhr/core';

/** The QR for `value`, drawn as one SVG path from core's module matrix (our own drawing, no image and no script from elsewhere). Decorative: the invite screen names it and gives the link in words. */
export function QrCode({ value }: { value: string }) {
  const { n, d } = useMemo(() => {
    const m = qrMatrix(value);
    return { n: m.length, d: m.flatMap((row, y) => darkRuns(row).map(([x, len]) => `M${x} ${y}h${len}v1h-${len}z`)).join('') };
  }, [value]);
  return (
    <svg className="qr-svg" viewBox={`0 0 ${n} ${n}`} width="240" height="240" aria-hidden="true" focusable="false" shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
