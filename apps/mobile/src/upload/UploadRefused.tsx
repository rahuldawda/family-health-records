// A refused file (SR-40, STORY-001 AC4): one fixed message per reason in the phone's words, never the reason code, never the file. Shown in UP-6's place; the title is the heading.
import { useTranslation } from 'react-i18next';
import { UploadFrame } from './frame.tsx';
import { Body, Button, Title, type Scale } from '../kit.tsx';

export interface UploadRefusedProps { reason: string; look?: Scale; onChooseAnother: () => void; onCancel: () => void }

export function UploadRefused(p: UploadRefusedProps) {
  const { t } = useTranslation();
  const large = p.reason === 'too_large';
  const body = large ? t('upload.tooLargeBodyNoLimit')
    : p.reason === 'encrypted' ? t('upload.refused.encryptedPhone')
    : p.reason === 'heic' ? t('upload.heicPhone')
    : p.reason === 'unsupported_type' ? t('upload.unsupportedType')
    : t('upload.refused.cannotOpen');
  return (
    <UploadFrame
      onBack={p.onCancel}
      look={p.look}
      footer={<>
        <Button kind="primary" testID="upload-choose-another" label={t('upload.chooseAnother')} onPress={p.onChooseAnother} />
        <Button kind="text" testID="upload-cancel" label={t('upload.cancel')} onPress={p.onCancel} />
      </>}
    >
      <Title focus error testID="upload-refused">{large ? t('upload.tooLargeTitle') : t('upload.refusedTitle')}</Title>
      <Body testID="upload-refused-body">{body}</Body>
    </UploadFrame>
  );
}
