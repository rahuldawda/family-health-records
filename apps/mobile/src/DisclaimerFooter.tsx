import { Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { DISCLAIMER_KEY, disclaimerFooterSpec, size } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { useReadMore } from './read-more-context.ts';
import { asText, useRegular } from './regular-sizes.tsx';
import { Text, textFamily } from './text.tsx';

/** The disclaimer footer (STORY-090, NAVIGATION 11.3): the last words in the scrolling content. It takes the system font scale, has no line limit and no fixed height. The short words (compliance, 1 January 2027) lead to
 * the whole text, "About and disclaimer"; Doctor Mode says all of it here, as a tap is no use there. */
export function DisclaimerFooter({ mode = 'standard' }: { mode?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  const c = useColors();
  const open = useReadMore();
  const spec = disclaimerFooterSpec(mode);
  const small = useRegular().type.bodySmall; // a screen with no Calm design keeps its words for a person in Calm (STORY-129)
  const words = { color: c[spec.colorRole], ...asText(mode === 'standard' ? small : spec.textStyle), ...(mode === 'doctor' ? textFamily : null), fontWeight: String(spec.textStyle.weight) as '400', paddingTop: spec.spaceAbove, paddingBottom: spec.spaceBelow };
  if (mode === 'doctor') return <Text testID="disclaimer-footer" style={words}>{t(DISCLAIMER_KEY)}</Text>;
  return (
    // one stop for TalkBack and one place to press: the sentence with the words that lead on
    <Pressable testID="disclaimer-more" accessibilityRole="link" accessibilityLabel={[t('look.disclaimer'), t('look.phone.readMoreSpoken')].join(' ')} onPress={open} style={{ minHeight: size.target }}>
      <Text testID="disclaimer-footer" style={words}>{t('look.disclaimer')} <Text style={{ color: c.onSurface }}>{t('look.readMore')}</Text></Text>
    </Pressable>
  );
}
