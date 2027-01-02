// UP-9 Saved: the title "Saved to <name>'s reports", what was read of the values (S5-A12: counts only, never a value), the removed-pages line again (those pages are gone for good) and the neutral "Not optimised" chip.
import { useTranslation } from 'react-i18next';
import { UploadFrame } from './frame.tsx';
import type { UploadResult } from './UploadReview.tsx';
import { Body, Button, Chip, Title, type Scale } from '../kit.tsx';
import { useLook } from '../look.ts';
import { ValueLines } from './ValueLines.tsx';

export function UploadSaved({ result, personName, look, onDone, onCheck }: { result: UploadResult; personName: string; look?: Scale; onDone: () => void; /** Given only to a person who may check values. */ onCheck?: () => void }) {
  const { t } = useTranslation();
  const toCheck = result.values?.toCheck ?? 0;
  // the look: the next step is the filled button and says how many; who may not check reads it instead
  const plain = useLook() && look !== 'calm';
  const check = toCheck > 0 ? onCheck : undefined;
  return (
    <UploadFrame look={look} footer={<>
      {check ? <Button kind={plain ? 'primary' : 'outlined'} testID="upload-check-values" label={plain ? t('review.card.checkCount', { count: toCheck }) : t('review.card.check', { count: toCheck })} onPress={check} /> : null}
      <Button kind={plain && check ? 'text' : 'primary'} testID="upload-done" label={t('upload.done')} onPress={onDone} />
    </>}>
      <Title focus testID="upload-saved">{personName ? t('upload.savedTo', { name: personName }) : t('upload.saved')}</Title>
      <ValueLines result={result} plain={plain} mayCheck={check !== undefined} />
      {result.removedPages > 0 ? <Body testID="upload-removed-pages">{t('upload.blankRemoved', { count: result.removedPages })}</Body> : null}
      {result.kind === 'not_optimised' ? <Chip testID="upload-chip-not-optimised">{t('upload.notOptimisedChip')}</Chip> : null}
    </UploadFrame>
  );
}
