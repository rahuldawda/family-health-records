// STORY-127: the sentences of the page that checks a report. One literal t() call each, so the key checker sees them.
import type { useTranslation } from 'react-i18next';
import { grouped, keepSign, markerName, shownForm, splitSign, type Doubt, type ReviewValue, type RowForm } from '@fhr/core';
import { testName } from '../words.ts';

type TFunction = ReturnType<typeof useTranslation>['t'];
/** The names the sentence about LDL and HDL is true for. */
const CHOLESTEROL = new Set(['LDL_C', 'HDL_C', 'NON_HDL_C', 'VLDL_C']);

/** What to check on a doubtful row (design section 3); `many`: said once for it and the rows below it. */
export function doubtWords(t: TFunction, doubt: Doubt, v: ReviewValue, many = false): string {
  const sign = splitSign(v.valueOriginal ?? '').printed;
  switch (doubt) {
    case 'name': return CHOLESTEROL.has(v.markerCode ?? '') ? t('checkAll.doubt.nameCholesterol') : t('checkAll.doubt.name');
    case 'sign': return sign ? t('checkAll.doubt.sign', { sign }) : many ? t('checkAll.doubt.allRows') : t('checkAll.doubt.all');
    case 'noUnit': return t('checkAll.doubt.noUnit');
    case 'number': return t('checkAll.doubt.number');
    case 'range': return t('checkAll.doubt.range');
    case 'fit': return t('checkAll.doubt.fit');
    case 'heading': return many ? t('checkAll.doubt.headings') : t('checkAll.doubt.heading');
    default: return many ? t('checkAll.doubt.allRows') : t('checkAll.doubt.all');
  }
}

export interface Shown { name: string; value: string; unit: string; /** "Report range 13 to 17", or null when none is printed. */ range: string | null; /** What the paper itself marks; the app says nothing of its own. */ mark: 'high' | 'low' | null }
/** What stands under "What the app read": as read, or as the person left it on the form. */
export function shownRow(t: TFunction, v: ReviewValue, form: RowForm | undefined): Shown {
  const flag = (v.flag ?? '').trim().toUpperCase();
  const mark = flag === 'H' || flag === 'HH' ? 'high' : flag === 'L' || flag === 'LL' ? 'low' : null;
  const between = v.refLow !== null && v.refHigh !== null ? t('review.read.rangeValue', { low: grouped(String(v.refLow)), high: grouped(String(v.refHigh)) }) : null;
  const words = (text: string): string | null => (text === '' ? null : keepSign(t('review.read.rangeText', { text })));
  if (!form || form.kind === 'same' || form.kind === 'notResult') return { name: testName(v), value: grouped(v.valueOriginal ?? ''), unit: v.unitOriginal ?? '', range: words(between ?? (v.refRangeText ?? '').trim()), mark };
  const s = shownForm(v, form);
  const untouched = s.range === (v.refRangeText ?? '').trim();
  return { name: s.markerCode ? markerName(s.markerCode) : s.ownTestName ?? '', value: grouped(s.value), unit: s.unit, range: words(untouched && between ? between : s.range), mark };
}
