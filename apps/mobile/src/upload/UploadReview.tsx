// UP-7 Check before saving (STORY-006 AC4, AC10, STORY-007 AC7): the same ids and keys as the web. Save and Cancel are pinned after the scroll content. Save is disabled through accessibilityState (never the `disabled` prop), so it
// stays focusable and says why: offline, the sentence of the phone is read with it and shown directly above it.
import { Text, View } from 'react-native';
import { space } from '@fhr/ui';
import { useTranslation } from 'react-i18next';
import type { UploadPreview } from '@fhr/core';
import { UploadFrame } from './frame.tsx';
import { sizePair, type SizeText } from './sizes.ts';
import { Banner, Body, Button, Title, type Scale } from '../kit.tsx';

export type UploadResult = Pick<UploadPreview, 'kind' | 'beforeBytes' | 'afterBytes' | 'keptPages' | 'removedPages'> & { hasText?: boolean };
export interface UploadReviewProps { person: string; result: UploadResult; online: boolean; saving: boolean; failed: boolean; /** The save got no answer: it may be saved. */ unsure?: boolean; look?: Scale; onSave: () => void; onCancel: () => void }

export function useSize() {
  const { t } = useTranslation();
  return (s: SizeText) => (s.unit === 'mb' ? t('upload.sizeMb', { n: s.n }) : t('upload.sizeKb', { n: s.n }));
}

export function UploadReview(p: UploadReviewProps) {
  const { t } = useTranslation();
  const size = useSize();
  const off = !p.online || p.saving;
  const [before, after] = sizePair(p.result.beforeBytes, p.result.afterBytes);
  const r = p.result;
  return (
    <UploadFrame
      look={p.look}
      footer={<>
        {p.failed ? <Banner error testID="upload-save-failed">{t('upload.saveFailed')}</Banner> : null}
        {p.unsure ? <Banner testID="upload-save-unsure">{t('upload.saveUnsure')}</Banner> : null}
        <Button kind="primary" testID="upload-save" label={p.saving ? t('upload.saving') : t('upload.saveReport')} disabled={off} hint={p.unsure ? t('upload.saveUnsure') : !p.online ? t('upload.offlineSavePhone') : undefined} onPress={() => { if (!off) p.onSave(); }} />
        <Button kind="text" testID="upload-cancel" label={t('upload.cancel')} onPress={p.onCancel} />
      </>}
    >
      <Title focus testID="upload-review-title">{t('upload.readyTitle')}</Title>
      <Body testID="upload-person-line">{t('upload.personLine', { name: p.person })}</Body>
      {r.kind === 'made_smaller' ? <Body testID="upload-made-smaller">{t('upload.madeSmaller', { before: size(before), after: size(after) })}</Body> : null}
      {r.kind === 'not_optimised' ? <View style={{ flexDirection: 'row' }}><Text importantForAccessibility="no" accessibilityElementsHidden style={{ marginRight: space[2] }}>{t('common.iconInfo')}</Text><View style={{ flex: 1 }}><Body testID="upload-not-optimised">{t('upload.notOptimised')}</Body></View></View> : null}
      {r.kind === 'photo' ? <><Body testID="upload-photos-as-is">{t('upload.photosAsIs')}</Body><Body testID="upload-no-ocr" muted>{t('upload.noOcrYet')}</Body></> : null}
      {r.removedPages > 0 ? <Body testID="upload-removed-pages">{t('upload.removedPages', { count: r.removedPages })}</Body> : null}
      {r.kind !== 'photo' ? <Body testID="upload-kept-pages">{t('upload.readyPages', { count: r.keptPages })}</Body> : null}
      {/* not with the unsure sentence: choosing the file again could then make a second copy */}
      {!p.online && !p.unsure ? <Body testID="upload-offline-reason" muted>{t('upload.offlineSavePhone')}</Body> : null}
    </UploadFrame>
  );
}
