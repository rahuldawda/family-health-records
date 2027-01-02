// STORY-134: the sentences of the page that checks a report, the same as on the web. One literal t() call each, so the key checker sees them.
import type { useTranslation } from 'react-i18next';
import { grouped, keepSign, markerName, shownForm, splitSign, type Doubt, type FieldIssues, type FormTitle, type PaperForm, type ReviewValue, type RowForm } from '@fhr/core';
import { testName } from '../words.ts';

type TFunction = ReturnType<typeof useTranslation>['t'];
/** The names the sentence about LDL and HDL is true for. */
const CHOLESTEROL = new Set(['LDL_C', 'HDL_C', 'NON_HDL_C', 'VLDL_C']);

/** What to check on a doubtful row. */
export function doubtWords(t: TFunction, doubt: Doubt, v: ReviewValue): string {
  const sign = splitSign(v.valueOriginal ?? '').printed;
  switch (doubt) {
    case 'name': return CHOLESTEROL.has(v.markerCode ?? '') ? t('checkAll.doubt.nameCholesterol') : t('checkAll.doubt.name');
    case 'sign': return sign ? t('checkAll.doubt.sign', { sign }) : t('checkAll.doubt.all');
    case 'noUnit': return t('checkAll.doubt.noUnit');
    case 'number': return t('checkAll.doubt.number');
    case 'range': return t('checkAll.doubt.range');
    case 'fit': return t('checkAll.doubt.fit');
    case 'heading': return t('checkAll.doubt.heading');
    default: return t('checkAll.doubt.all');
  }
}

/** What is missing on the row is the title of its form. */
export const formTitleWords = (t: TFunction, title: FormTitle): string =>
  title === 'test' ? t('checkAll.form.test') : title === 'number' ? t('checkAll.form.number') : title === 'nothing' ? t('checkAll.form.nothing') : t('checkAll.form.fix');

export interface Shown { name: string; value: string; unit: string; /** "Report range 13 to 17", or null when none is printed. */ range: string | null; /** What the paper itself marks; the app says nothing of its own. */ mark: 'high' | 'low' | null }
/** What the app read, or what the person left on the form. */
export function shownRow(t: TFunction, v: ReviewValue, form: RowForm | undefined): Shown {
  const flag = (v.flag ?? '').trim().toUpperCase();
  const mark = flag === 'H' || flag === 'HH' ? 'high' : flag === 'L' || flag === 'LL' ? 'low' : null;
  const between = v.refLow !== null && v.refHigh !== null ? t('review.read.rangeValue', { low: grouped(String(v.refLow)), high: grouped(String(v.refHigh)) }) : null;
  const words = (text: string): string | null => (text === '' ? null : keepSign(t('review.read.rangeText', { text })));
  if (!form || form.kind === 'same' || form.kind === 'notResult') return { name: testName(v), value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '', range: words(between ?? (v.refRangeText ?? '').trim()), mark };
  const s = shownForm(v, form);
  const untouched = s.range === (v.refRangeText ?? '').trim();
  return { name: s.markerCode ? markerName(s.markerCode) : s.ownTestName ?? '', value: s.value, unit: s.unit, range: words(untouched && between ? between : s.range), mark };
}

/** The words under each field that needs something; one literal key each. */
export function fieldWords(t: TFunction, f: PaperForm, issues: FieldIssues): { name: string | null; test: string | null; value: string | null; unit: string | null; range: string | null } {
  return {
    name: issues.name ? t('checkAll.form.nameMissing') : null,
    test: issues.test ? t('review.change.test') : null,
    value: issues.value ? t('checkAll.form.valueMissing') : null,
    unit: issues.unit === 'fit' && f.markerCode && f.unit.trim() === '' ? t('changes.chooseUnit') : issues.unit === 'fit' && f.markerCode ? t('review.change.unitMismatch', { test: markerName(f.markerCode) }) : issues.unit ? t('checkAll.form.unitCheck') : null,
    range: issues.range ? t('checkAll.form.rangeCheck') : null,
  };
}
