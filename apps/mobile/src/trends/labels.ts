import type { useTranslation } from 'react-i18next';
import type { GroupKey, PresetKey } from '@fhr/core';

type TFunction = ReturnType<typeof useTranslation>['t'];

// One literal t() call per word, so the key checker sees each key.
export function groupLabel(t: TFunction, key: GroupKey): string {
  switch (key) {
    case 'cholesterol': return t('trends.group.cholesterol');
    case 'sugar': return t('trends.group.sugar');
    case 'thyroid': return t('trends.group.thyroid');
    case 'liver': return t('trends.group.liver');
    case 'kidney': return t('trends.group.kidney');
    case 'bloodCount': return t('trends.group.bloodCount');
    case 'iron': return t('trends.group.iron');
    case 'clotting': return t('trends.group.clotting');
    case 'vitamins': return t('trends.group.vitamins');
    case 'electrolytes': return t('trends.group.electrolytes');
    case 'minerals': return t('trends.group.minerals');
    case 'heart': return t('trends.group.heart');
    case 'hormones': return t('trends.group.hormones');
    case 'immunity': return t('trends.group.immunity');
    case 'infections': return t('trends.group.infections');
    case 'urine': return t('trends.group.urine');
    default: return t('trends.group.other');
  }
}
export function presetLabel(t: TFunction, key: PresetKey): string {
  switch (key) {
    case 'cholesterol': return t('trends.preset.cholesterol');
    case 'sugar': return t('trends.preset.sugar');
    case 'thyroid': return t('trends.preset.thyroid');
    default: return t('trends.preset.kidney');
  }
}
