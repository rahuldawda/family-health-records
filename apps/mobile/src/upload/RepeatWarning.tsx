// UP-7 repeat warning on the phone (S5-A9, STORY-009 AC3 and AC4): the same ids and words as the web. Neutral style (surfaceContainerHigh, a 1 dp outline, an info mark), never an alert.
// "Skip" is the default: first, filled. the second button saves at once. Both go inert while a save runs; the second button also waits for what Save report waits for besides the warning.
import { View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import type { WarningView } from '@fhr/core';
import { space, typeInCalm } from '@fhr/ui';
import { Body, Button, useColors, useScale } from '../kit.tsx';
import { asText, useRadius } from '../regular-sizes.tsx';

type T = ReturnType<typeof useTranslation>['t'];
/** The sentence of one warning. Each key is written out, so the key check can see it is used. */
export function sentenceOf(t: T, v: WarningView): string {
  const o = { name: v.name, date: v.date ? formatDate(v.date) : '' };
  switch (v.key) {
    case 'same': return t('upload.repeat.same', o);
    case 'sameAdded': return t('upload.repeat.sameAdded', o);
    case 'other': return t('upload.repeat.other', o);
    case 'otherAdded': return t('upload.repeat.otherAdded', o);
    case 'trash': return t('upload.repeat.trash', o);
    case 'trashNoDate': return t('upload.repeat.trashNoDate', o);
    case 'content': return t('upload.repeat.content', { lab: v.lab ?? '', date: o.date });
    default: return t('upload.repeat.family');
  }
}

export interface RepeatWarningProps {
  view: WarningView | null; failed: boolean; checking: boolean; who: string;
  saving: boolean; pressed: 'report' | 'anyway'; blocked: boolean; hint?: string;
  onSkip: () => void; onSaveAnyway: () => void;
  /** Receives the "Skip" button, so the screen can move TalkBack focus to it. */
  skipRef?: (node: unknown) => void; calm?: boolean;
}

export function RepeatWarning(p: RepeatWarningProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  if (p.checking) return <Body testID="upload-repeat-checking" live muted>{t('upload.repeat.checking')}</Body>;
  const v = p.view;
  if (!p.failed && !v) return null;
  const card = { backgroundColor: c.surfaceContainerHigh, borderColor: c.outline, borderWidth: 1, borderRadius: radius.md, padding: space[4], marginVertical: space[4] } as const;
  const icon = <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface, marginRight: space[2] }, p.calm ? asText(typeInCalm.headline) : null]}>{t('common.iconInfo')}</Text>;
  if (p.failed || !v) {
    return (
      <View testID="upload-repeat" style={card}>
        <View style={{ flexDirection: 'row' }}>{icon}<Text accessible testID="upload-repeat-failed" style={[sc.body, { flex: 1, color: c.onSurface }]}>{t('upload.repeat.failed')}</Text></View>
      </View>
    );
  }
  const anyway = p.saving && p.pressed === 'anyway' ? t('upload.saving') : v.forOther ? t('upload.repeat.saveFor', { name: p.who }) : t('upload.repeat.saveAnyway');
  return (
    <View testID="upload-repeat" style={card}>
      <View style={{ flexDirection: 'row' }}>
        {icon}
        <Text accessible testID={`upload-repeat-${v.id}`} style={[sc.body, { flex: 1, color: c.onSurface }]}>{sentenceOf(t, v)}</Text>
      </View>
      <Button kind="primary" testID="upload-repeat-skip" label={t('upload.repeat.skip')} disabled={p.saving} focusRef={p.skipRef} onPress={p.onSkip} />
      <Button kind="text" testID="upload-repeat-save" label={anyway} disabled={p.saving || p.blocked} hint={p.hint} pressWhenDisabled onPress={p.onSaveAnyway} />
    </View>
  );
}
