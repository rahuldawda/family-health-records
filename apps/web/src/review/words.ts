// The review's sentences. One literal t() call per sentence, so the key checker sees each key; the numbers come from core, the words from the catalogue.
import type { useTranslation } from 'react-i18next';
type TFunction = ReturnType<typeof useTranslation>['t'];
import { dayMonthYear, getMarker, statusOf, type ReportRow, type ReviewValue } from '@fhr/core';

export const reportTitle = (t: TFunction, date: string | null): string => (date ? t('review.report.title', { date: dayMonthYear(date) }) : t('review.report.undated'));
export const sizeLine = (t: TFunction, values: number, reports: number): string => t('review.size', { count: values, reports: t('review.reportCount', { count: reports }) });
export const progressLine = (t: TFunction, p: { n: number; total: number; left: number }): string => [t('review.check.valueOf', { n: p.n, total: p.total }), t('review.check.left', { count: p.left })].join(' ');
export const valueOfLine = (t: TFunction, p: { n: number; total: number }): string => t('review.check.valueOf', { n: p.n, total: p.total });
export const checkedLine = (t: TFunction, r: ReportRow): string => t('review.report.progress', { checked: r.checked, total: r.total });
export const snackWords = (t: TFunction, kind: 'matches' | 'removed' | 'changed'): string => (kind === 'matches' ? t('review.done.matches') : kind === 'removed' ? t('review.done.removed') : t('review.done.changed'));

/** The test's name: the dictionary's, or what the paper printed. */
export const testName = (v: ReviewValue): string => (v.markerCode ? getMarker(v.markerCode)?.name : undefined) ?? v.rawText;

export interface ReadModel { name: string; value: string; unit: string; range: string | null; state: 'high' | 'low' | 'in_range' | 'no_range'; low: string | null; high: string | null }
/** What the read-as block shows, from the stored row as read (the range is the report's own; never a population range). */
export function readModel(t: TFunction, v: ReviewValue): ReadModel {
  const unit = v.unitNormalised ?? v.unitOriginal ?? '';
  const num = v.valueNormalised ?? (v.valueOriginal !== null && v.valueOriginal.trim() !== '' && Number.isFinite(Number(v.valueOriginal)) ? Number(v.valueOriginal) : null);
  const state = statusOf({ flag: v.flag, value: num, refLow: v.refLow, refHigh: v.refHigh, refText: v.refRangeText });
  const both = v.refLow !== null && v.refHigh !== null;
  const range = both ? t('review.read.rangeBetween', { low: v.refLow, high: v.refHigh, unit }).trim() : v.refRangeText ? t('review.read.rangeText', { text: v.refRangeText }) : null;
  return { name: testName(v), value: v.valueOriginal ?? '', unit: v.unitOriginal ?? unit, range, state, low: v.refLow === null ? null : String(v.refLow), high: v.refHigh === null ? null : String(v.refHigh) };
}
export function readLabel(t: TFunction, m: ReadModel, statusWord: string): string {
  const rangeShort = m.low !== null && m.high !== null ? t('review.read.rangeValue', { low: m.low, high: m.high }) : m.range;
  return rangeShort ? t('review.read.label', { test: m.name, value: m.value, unit: m.unit, status: statusWord, range: rangeShort }) : t('review.read.labelNoRange', { test: m.name, value: m.value, unit: m.unit, status: statusWord });
}
