// The words of a correction: a value with a sign ("< 5") is written as printed and said in words. One literal t() call per sentence, so the key checker sees each key.
import type { useTranslation } from 'react-i18next';
import { printedValue, shownValue, spokenSigned, type PointWords, type ValueSign } from '@fhr/core';

type TFunction = ReturnType<typeof useTranslation>['t'];

/** A value and its unit as they are written, and as TalkBack says them: a sign is said in words ("under 5 mg/dL"), and then the unit is part of `said`. */
export function saidValue(text: string, unit: string, words: PointWords): { signed: boolean; shown: { value: string; unit: string }; said: { value: string; unit: string } } {
  const signed = !!printedValue(text)?.bound;
  const shown = { value: shownValue(text), unit };
  return { signed, shown, said: signed ? { value: spokenSigned(text, words, unit), unit: '' } : shown };
}
/** A sentence whose unit was said with the value: no space is left before a full stop or at an end. */
export const tidy = (s: string): string => s.replace(/ +(?=\.|$)/g, '').replace(/ {2,}/g, ' ');
export const signWord = (t: TFunction, sign: ValueSign): string =>
  sign === '' ? t('changes.sign.none') : sign === '<' ? t('changes.sign.lt') : sign === '<=' ? t('changes.sign.lte') : sign === '>' ? t('changes.sign.gt') : t('changes.sign.gte');
/** TalkBack reads the choice without the sign in brackets. */
export const signSpoken = (t: TFunction, sign: ValueSign): string =>
  sign === '' ? t('changes.sign.none') : sign === '<' ? t('changes.sign.ltSpoken') : sign === '<=' ? t('changes.sign.lteSpoken') : sign === '>' ? t('changes.sign.gtSpoken') : t('changes.sign.gteSpoken');
/** The end of an id: `correct-sign-<this>`. */
export const signId = (sign: ValueSign): string => (sign === '' ? 'none' : sign === '<' ? 'lt' : sign === '<=' ? 'lte' : sign === '>' ? 'gt' : 'gte');
