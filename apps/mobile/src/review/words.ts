// The review's sentences. One literal t() call per sentence, so the key checker sees each key; the numbers come from core, the words from the catalogue.
import type { useTranslation } from 'react-i18next';
type TFunction = ReturnType<typeof useTranslation>['t'];
import { dayMonthYear, getMarker, keepSign, printedValue, shownStatus, spokenSigned, type RangeLineRow, type ReportRow, type ReviewValue, type Status } from '@fhr/core';

export const reportTitle = (t: TFunction, date: string | null): string => (date ? t('review.report.title', { date: dayMonthYear(date) }) : t('review.report.undated'));
export const sizeLine = (t: TFunction, values: number, reports: number): string => t('review.size', { count: values, reports: t('review.reportCount', { count: reports }) });
/** `reports`: how many reports wait. With one report "left in all" would only count down what the first sentence counts up (STORY-122). */
export const progressLine = (t: TFunction, p: { n: number; total: number; left: number }, reports: number): string => {
  const first = t('review.check.valueOf', { n: p.n, total: p.total });
  return reports > 1 ? [first, t('review.check.left', { count: p.left })].join(' ') : first;
};
export const checkedLine = (t: TFunction, r: ReportRow): string => t('review.report.progress', { checked: r.checked, total: r.total });
export const snackWords = (t: TFunction, kind: 'matches' | 'removed' | 'changed'): string => (kind === 'matches' ? t('review.done.matches') : kind === 'removed' ? t('review.done.removed') : t('review.done.changed'));

/** The test's name: the dictionary's, or what the paper printed. */
export const testName = (v: ReviewValue): string => (v.markerCode ? getMarker(v.markerCode)?.name : undefined) ?? v.rawText;

/** `state` is null beside a printed range or reference that decides nothing (core shownStatus): no status is shown or spoken. `refText` is the reference as printed. */
export interface ReadModel { name: string; value: string; unit: string; range: string | null; state: Status | null; low: string | null; high: string | null; refText: string | null; /** What the range line is drawn from: the value and the range both as printed; none without a status. */ line: RangeLineRow | null }
/** What the read-as block shows, from the stored row as read (the range is the report's own; never a population range). */
export function readModel(t: TFunction, v: ReviewValue): ReadModel {
  const unit = v.unitOriginal ?? v.unitNormalised ?? '';
  // the range is stored as printed, so it is compared with the printed number and named with the printed unit
  const state = shownStatus({ flag: v.flag, valueOriginal: v.valueOriginal, refLow: v.refLow, refHigh: v.refHigh, refText: v.refRangeText, unit: v.unitOriginal });
  const both = v.refLow !== null && v.refHigh !== null;
  const range = both ? t('review.read.rangeBetween', { low: v.refLow, high: v.refHigh, unit }).trim() : v.refRangeText ? keepSign(t('review.read.rangeText', { text: v.refRangeText })) : null;
  const line = state === null ? null : { valueText: v.valueOriginal ?? '', unit, low: v.refLow, high: v.refHigh, rangeUnit: unit, refText: v.refRangeText, status: state };
  return { name: testName(v), value: v.valueOriginal ?? '', unit, range, state, line, low: v.refLow === null ? null : String(v.refLow), high: v.refHigh === null ? null : String(v.refHigh), refText: v.refRangeText };
}
/** What is spoken for the block. `unverified` follows the "Unverified" chip: true for a value still to check or accepted by the app, false for one a person confirmed. */
export function readLabel(t: TFunction, m: ReadModel, statusWord: string | null, unverified = true): string {
  // the catalogue's sentence says "report range" itself, so it takes the numbers or the printed words, never the visible "Report range ..." line
  const range = m.low !== null && m.high !== null ? t('review.read.rangeValue', { low: m.low, high: m.high }) : m.refText;
  // a sign is spoken in words; the visible value keeps it
  const value = printedValue(m.value)?.bound ? spokenSigned(m.value, { under: t('trends.words.under'), over: t('trends.words.over'), orUnder: (v) => t('trends.words.orUnder', { value: v }), orOver: (v) => t('trends.words.orOver', { value: v }) }) : m.value;
  const said = { test: m.name, value, unit: m.unit };
  // with no status there is always a printed reference
  if (statusWord === null) return unverified ? t('review.read.labelNoStatus', { ...said, range }) : t('review.read.checkedNoStatus', { ...said, range });
  if (range) return unverified ? t('review.read.label', { ...said, status: statusWord, range }) : t('review.read.checked', { ...said, status: statusWord, range });
  return unverified ? t('review.read.labelNoRange', { ...said, status: statusWord }) : t('review.read.checkedNoRange', { ...said, status: statusWord });
}
