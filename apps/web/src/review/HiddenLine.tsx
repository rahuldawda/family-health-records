import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** "Part of the row is hidden" under the block that says what was read (design section 147). Once shown, its place stays for this value, so nothing below moves back; while the row is whole it is neither seen nor read out. */
export function HiddenLine({ hidden, keep = false }: { hidden: boolean; /** Its place is there from the start (the sheet of one value, where a button stands under it). */ keep?: boolean }) {
  const { t } = useTranslation();
  const [kept, setKept] = useState(hidden || keep);
  if (hidden && !kept) setKept(true);
  if (!kept && !hidden) return null;
  return <p className={hidden ? 'review-row-hidden' : 'review-row-hidden review-row-hidden--kept'} data-testid="review-crop-hidden">{t('review.crop.hidden')}</p>;
}
