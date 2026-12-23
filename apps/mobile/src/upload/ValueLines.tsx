import { useTranslation } from 'react-i18next';
import { Body } from '../kit.tsx';
import type { UploadResult } from './UploadReview.tsx';

/** UP-9 (S5-A12, STORY-108): what the app read of this report. Counts only: no value, name or date is on this screen. */
export function ValueLines({ result }: { result: UploadResult }) {
  const { t } = useTranslation();
  const v = result.values;
  const line = (testId: string, text: string) => <Body testID={testId}>{text}</Body>;
  const earlier = result.savedEarlier ? line('upload-saved-earlier', t('upload.savedEarlier')) : null;
  if (result.kind === 'photo' || result.hasText === false || v?.state === 'not_read') return <>{earlier}{line('upload-values-not-read', t('upload.savedNotRead'))}</>;
  if (!v) return earlier;
  return (
    <>
      {earlier}
      {v.state === 'saved' ? line('upload-values-read', t('upload.values.read', { count: v.count })) : null}
      {v.state === 'saved' && v.toCheck > 0 ? line('upload-values-to-check', t('upload.values.toCheck', { count: v.toCheck })) : null}
      {v.state === 'none' ? line('upload-values-none', t('upload.values.none')) : null}
      {v.state === 'unreadable' ? line('upload-values-unreadable', t('upload.values.unreadable')) : null}
      {v.state === 'not_saved' ? line('upload-values-not-saved', t('upload.values.notSaved')) : null}
      {v.unreadPages > 0 ? line('upload-values-pages-unread', t('upload.values.pagesUnread', { count: v.unreadPages })) : null}
      {v.unreadRows > 0 ? line('upload-values-rows-unread', t('upload.values.rowsUnread')) : null}
    </>
  );
}
