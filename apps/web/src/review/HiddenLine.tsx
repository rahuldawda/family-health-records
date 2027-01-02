import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** The line on the sheet of one value; the picture is described by it. */
export const HIDDEN_ID = 'value-row-hidden';

/** "Part of the row is hidden" under the block that says what was read (design section 147). Once shown, its place stays for this value, so nothing below moves back; while the row is whole it is neither seen nor read out. */
export function HiddenLine({ hidden, keep = false, id }: { hidden: boolean; /** For the picture, which is described by this line where the line stands after it in the page. */ id?: string; /** Its place is there from the start (the sheet of one value, where a button stands under it). */ keep?: boolean }) {
  const { t } = useTranslation();
  const [kept, setKept] = useState(hidden || keep);
  if (hidden && !kept) setKept(true);
  if (!kept && !hidden) return null;
  return <p id={id} className={hidden ? 'review-row-hidden' : 'review-row-hidden review-row-hidden--kept'} data-testid="review-crop-hidden">{t('review.crop.hidden')}</p>;
}
