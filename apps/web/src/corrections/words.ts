// The sentences of a correction: one literal t() call per sentence, so the key checker sees each key.
import type { useTranslation } from 'react-i18next';
import { dayMonthYear, markerName, printedValue, shownValue, spokenSigned, type CorrectionValue, type PointWords, type ReasonCode, type ValueSign } from '@fhr/core';

type TFunction = ReturnType<typeof useTranslation>['t'];

export const testOf = (v: CorrectionValue): string => (v.markerCode ? markerName(v.markerCode) : v.rawText);
export const reportOf = (t: TFunction, v: CorrectionValue): string => (v.docDate ? t('review.report.title', { date: dayMonthYear(v.docDate) }) : t('review.report.undated'));
export const reasonWord = (t: TFunction, code: ReasonCode): string =>
  code === 'read_wrong' ? t('changes.reason.read_wrong') : code === 'typed_wrong' ? t('changes.reason.typed_wrong') : code === 'lab_corrected' ? t('changes.reason.lab_corrected') : t('changes.reason.other');

/** A value and its unit as they are written, and as a screen reader says them: a sign is said in words ("under 5 mg/dL"), and then the unit is part of `said`. */
export function saidValue(text: string, unit: string, words: PointWords): { signed: boolean; shown: { value: string; unit: string }; said: { value: string; unit: string } } {
  const signed = !!printedValue(text)?.bound;
  const shown = { value: shownValue(text), unit };
  return { signed, shown, said: signed ? { value: spokenSigned(text, words, unit), unit: '' } : shown };
}
/** A sentence whose unit was said with the value: no space is left before a full stop or at an end. */
export const tidy = (s: string): string => s.replace(/ +(?=\.|$)/g, '').replace(/ {2,}/g, ' ');
export const signWord = (t: TFunction, sign: ValueSign): string =>
  sign === '' ? t('changes.sign.none') : sign === '<' ? t('changes.sign.lt') : sign === '<=' ? t('changes.sign.lte') : sign === '>' ? t('changes.sign.gt') : t('changes.sign.gte');
/** The end of an id: `correct-sign-<this>`. */
export const signId = (sign: ValueSign): string => (sign === '' ? 'none' : sign === '<' ? 'lt' : sign === '<=' ? 'lte' : sign === '>' ? 'gt' : 'gte');
