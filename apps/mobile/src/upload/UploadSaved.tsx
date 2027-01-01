// UP-9 Saved: the title "Saved to <name>'s reports", what was read of the values (S5-A12: counts only, never a value), the removed-pages line again (those pages are gone for good) and the neutral "Not optimised" chip.
import { useTranslation } from 'react-i18next';
import { UploadFrame } from './frame.tsx';
import type { UploadResult } from './UploadReview.tsx';
import { Body, Button, Chip, Title, type Scale } from '../kit.tsx';
import { ValueLines } from './ValueLines.tsx';

export function UploadSaved({ result, personName, look, onDone, onCheck }: { result: UploadResult; personName: string; look?: Scale; onDone: () => void; /** Given only to a person who may check values. */ onCheck?: () => void }) {
  const { t } = useTranslation();
  const toCheck = result.values?.toCheck ?? 0;
  return (
    <UploadFrame look={look} footer={<>
      {onCheck && toCheck > 0 ? <Button kind="outlined" testID="upload-check-values" label={t('review.card.check', { count: toCheck })} onPress={onCheck} /> : null}
      <Button kind="primary" testID="upload-done" label={t('upload.done')} onPress={onDone} />
    </>}>
      <Title focus testID="upload-saved">{personName ? t('upload.savedTo', { name: personName }) : t('upload.saved')}</Title>
      <ValueLines result={result} />
      {result.removedPages > 0 ? <Body testID="upload-removed-pages">{t('upload.blankRemoved', { count: result.removedPages })}</Body> : null}
      {result.kind === 'not_optimised' ? <Chip testID="upload-chip-not-optimised">{t('upload.notOptimisedChip')}</Chip> : null}
    </UploadFrame>
  );
}
