import { View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { space, typeLook, type TypeStyle } from '@fhr/ui';
import { Text } from './text.tsx';
import { useTextScale } from './text-scale.tsx';
import { useColors } from './kit.tsx';
import { asText } from './regular-sizes.tsx';

/** High and Low as the look marks them (STORY-132 AC6): a triangle up or down, hollow when nobody checked the value. A drawing beside the word, so TalkBack skips it. */
export function StatusMark({ state, hollow, testID, base = typeLook.quiet.size }: { state: 'high' | 'low'; hollow?: boolean; testID?: string; /** The size of the words beside it. */ base?: number }) {
  const c = useColors();
  const ink = state === 'high' ? c.high : c.low;
  const k = Math.min(Math.max(useTextScale(), 1), 2) * Math.max(1, base / typeLook.quiet.size);
  return (
    <Svg testID={testID} width={10 * k} height={9 * k} viewBox="0 0 10 9" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Path d={state === 'high' ? 'M5 .8 9.2 8.2H.8Z' : 'M5 8.2.8.8h8.4Z'} fill={hollow ? 'none' : ink} stroke={ink} strokeWidth={hollow ? 1.5 : 0.5} strokeLinejoin="round" />
    </Svg>
  );
}

/** Status in words, in the quiet size: High and Low with their mark and ink; everything else in quiet ink without a colour. */
export function StatusWord({ state, hollow, word, testID, markID, large, text }: { /** Calm, and a screen it has no sizes for: its own size of words (OD-068: the marks of the look, the sizes of today). */ text?: TypeStyle; /** At the reading size, where it stands beside the value it is about. */ large?: boolean; state: string; hollow?: boolean; /** The word, when it is not High or Low. */ word: string; testID?: string; markID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const judged = state === 'high' || state === 'low' ? state : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      {judged ? <StatusMark state={judged} hollow={hollow} testID={markID} {...(text ? { base: text.size } : {})} /> : null}
      <Text testID={testID} style={{ ...asText(text ?? (large ? typeLook.text : typeLook.quiet)), flexShrink: 1, color: judged === 'high' ? c.high : judged === 'low' ? c.low : c.ink2 }}>{judged === 'high' ? t('status.high') : judged === 'low' ? t('status.low') : word}</Text>
    </View>
  );
}
