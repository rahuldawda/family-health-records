// UP-9 Saved: the title, "Saved to <name>'s reports.", the removed-pages line again (those pages are gone for good), the neutral "Not optimised" chip, and for a photo or a scan that the app has not read it. Never a count of values.
import { useTranslation } from 'react-i18next';
import { UploadFrame } from './frame.tsx';
import type { UploadResult } from './UploadReview.tsx';
import { Body, Button, Chip, Title, type Scale } from '../kit.tsx';

export function UploadSaved({ result, personName, look, onDone }: { result: UploadResult; personName: string; look?: Scale; onDone: () => void }) {
  const { t } = useTranslation();
  return (
    <UploadFrame look={look} footer={<Button kind="primary" testID="upload-done" label={t('upload.done')} onPress={onDone} />}>
      <Title focus testID="upload-saved">{t('upload.saved')}</Title>
      <Body testID="upload-saved-to">{t('upload.savedTo', { name: personName })}</Body>
      {result.kind === 'photo' || result.hasText === false ? <Body testID="upload-values-not-read">{t('upload.savedNotRead')}</Body> : null}
      {result.removedPages > 0 ? <Body testID="upload-removed-pages">{t('upload.removedPages', { count: result.removedPages })}</Body> : null}
      {result.kind === 'not_optimised' ? <Chip testID="upload-chip-not-optimised">{t('upload.notOptimisedChip')}</Chip> : null}
    </UploadFrame>
  );
}
