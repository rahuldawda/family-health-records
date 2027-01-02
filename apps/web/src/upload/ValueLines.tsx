import { useTranslation } from 'react-i18next';
import { valueLines, type ValueLine } from '@fhr/core';
import type { UploadResult } from './UploadReview.tsx';

/** UP-9 (S5-A12, STORY-108; design contract S5-A12 section 2): what the app read of this report. Core decides which lines; counts only, so no value, name or date is on this screen. */
export function ValueLines({ result, short = false }: { result: UploadResult; /** The Standard look: how many wait is on the button or in its place, and what was read is not said twice (clinical decision of 2 January 2027). */ short?: boolean }) {
  const { t } = useTranslation();
  const line = (testId: string, text: string) => <p key={testId} className="upload-line" data-testid={testId}>{text}</p>;
  const of = (l: ValueLine) => {
    switch (l.kind) {
      case 'read': return line('upload-values-read', t('upload.values.read', { count: l.count }));
      case 'allWaiting': return line('upload-values-waiting', l.maybe ? t('upload.values.allWaitMaybe', { count: l.count }) : t('upload.values.allWait', { count: l.count }));
      case 'allInTrends': return line('upload-values-trends', t('upload.values.allInTrends', { count: l.count }));
      case 'someInTrends': return line('upload-values-trends', t('upload.values.someInTrends', { count: l.count }));
      case 'waiting': {
        const first = t('upload.values.waiting', { count: l.count });
        return line('upload-values-waiting', l.trends ? [first, l.maybe ? t('upload.values.waitingTrendsMaybe', { count: l.count }) : t('upload.values.waitingTrends', { count: l.count })].join(' ') : first);
      }
      case 'noDate': return line('upload-values-no-date', t('upload.values.noDate'));
      case 'none': return line('upload-values-none', t('upload.values.none'));
      case 'unreadable': return line('upload-values-unreadable', t('upload.values.unreadable'));
      case 'notSaved': return line('upload-values-not-saved', t('upload.values.notSaved'));
      case 'notRead': return line('upload-values-not-read', t('upload.savedNotRead'));
      case 'pagesUnread': return line('upload-values-pages-unread', t('upload.values.pagesUnread', { count: l.count }));
      case 'rowsUnread': return line('upload-values-rows-unread', t('upload.values.rowsUnread'));
      case 'ownCopy': return line('upload-values-own-copy', t('upload.values.ownCopy'));
    }
  };
  return (
    <>
      {valueLines(result).filter((l) => !short || (l.kind !== 'read' && l.kind !== 'waiting' && l.kind !== 'allWaiting')).map(of)}
    </>
  );
}
