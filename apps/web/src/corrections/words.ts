// The sentences of a correction: one literal t() call per sentence, so the key checker sees each key.
import type { useTranslation } from 'react-i18next';
import { dayMonthYear, markerName, type CorrectionValue, type ReasonCode } from '@fhr/core';

type TFunction = ReturnType<typeof useTranslation>['t'];

export const testOf = (v: CorrectionValue): string => (v.markerCode ? markerName(v.markerCode) : v.rawText);
export const reportOf = (t: TFunction, v: CorrectionValue): string => (v.docDate ? t('review.report.title', { date: dayMonthYear(v.docDate) }) : t('review.report.undated'));
export const reasonWord = (t: TFunction, code: ReasonCode): string =>
  code === 'read_wrong' ? t('changes.reason.read_wrong') : code === 'typed_wrong' ? t('changes.reason.typed_wrong') : code === 'lab_corrected' ? t('changes.reason.lab_corrected') : t('changes.reason.other');
