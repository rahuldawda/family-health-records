import type { useTranslation } from 'react-i18next';
import { dayMonthYear, type PointWords } from '@fhr/core';
import { saidValue } from '../corrections/words.ts';

type TFunction = ReturnType<typeof useTranslation>['t'];

/** "Correct Hemoglobin, 11.6 g/dL, 12 Dec 2026"; a printed sign is said in words. */
export function correctLabelOf(t: TFunction, words: PointWords, i: { seriesName: string; valueText: string; unit: string; date: string }): string {
  const value = /^[<>]/.test(i.valueText.trim()) ? saidValue(i.valueText, i.unit, words).said.value : `${i.valueText} ${i.unit}`;
  return t('changes.correctLabel', { test: i.seriesName, value, date: dayMonthYear(i.date) });
}
