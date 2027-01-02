import type { Status } from '@fhr/core';

/** The mark of a status (docs/design/look/components.md section 4): triangle up, triangle down, a dot in range. Hollow while nobody has checked the value. It only repeats the word beside it, so it is hidden from screen readers. */
export function Glyph({ status, hollow = false }: { status: Status; hollow?: boolean }) {
  const r = hollow ? 4.2 : 5; const h = hollow ? 3.8 : 4.5;
  const up = status === 'high' ? 1 : -1;
  return (
    <svg className="look-glyph" data-hollow={hollow ? 'true' : undefined} data-status={status} width="10" height="9" aria-hidden="true" focusable="false">
      {status === 'high' || status === 'low' ? <path d={`M${5 - r} ${4.5 + up * h}H${5 + r}L5 ${4.5 - up * h}Z`} /> : <circle cx="5" cy="4.5" r={hollow ? 3 : 3.5} />}
    </svg>
  );
}
