import { useTranslation } from 'react-i18next';
import { valueLines, type ValueLine } from '@fhr/core';
import { Body } from '../kit.tsx';
import type { UploadResult } from './UploadReview.tsx';

/** UP-9 (S5-A12, STORY-108; design contract S5-A12 section 2): what the app read of this report. Core decides which lines; counts only, so no value, name or date is on this screen. */
export function ValueLines({ result, plain, mayCheck }: { result: UploadResult; /** The look (clinical review, 2 January 2027): what the button or another line says already is left out. */ plain?: boolean; /** The button "Check 3 values" stands on the page. */ mayCheck?: boolean }) {
  const { t } = useTranslation();
  const line = (testId: string, text: string) => <Body key={testId} testID={testId}>{text}</Body>;
  const of = (l: ValueLine) => {
    if (plain && l.kind === 'read') return null;
    if (plain && (l.kind === 'waiting' || l.kind === 'allWaiting')) return mayCheck ? null : line('upload-values-waiting', t('look.phone.toCheck', { count: l.count }));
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
      {valueLines(result).map(of)}
    </>
  );
}
