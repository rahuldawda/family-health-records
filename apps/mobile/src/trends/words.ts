import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { PointWords } from '@fhr/core';

/** The words the chart sentences use, from the catalogue (one literal t() call each, so the key checker sees every key). */
export function usePointWords(): PointWords {
  const { t } = useTranslation();
  return useMemo<PointWords>(() => ({
    high: t('status.high'), low: t('status.low'), inRange: t('status.inRange'), noRange: t('status.noRange'),
    unverified: t('trends.words.unverified'), corrected: t('changes.correctedWord'), sourceDeleted: t('trends.words.sourceDeleted'),
    reportRange: t('trends.words.reportRange'), under: t('trends.words.under'), upTo: t('trends.words.upTo'), over: t('trends.words.over'), to: t('trends.words.to'),
    result: t('trends.words.result'), results: t('trends.words.results'), latest: t('trends.words.latest'),
    converted: t('trends.words.converted'), printed: t('trends.words.printed'), asPrinted: t('trends.words.asPrinted'), about: t('trends.words.about'),
    unclear: t('status.unclear'), notDrawn: t('trends.words.notDrawn'), orUnder: (value) => t('trends.words.orUnder', { value }), orOver: (value) => t('trends.words.orOver', { value }),
  }), [t]);
}
