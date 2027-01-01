import { Text, textFamily } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { DISCLAIMER_KEY, disclaimerFooterSpec } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { asText, useRegular } from './regular-sizes.tsx';

/** The disclaimer footer (STORY-090, NAVIGATION 11.3): one Text, last in the scrolling content. It takes the system font scale, has no line limit and no fixed height. */
export function DisclaimerFooter({ mode = 'standard' }: { mode?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  const c = useColors();
  const spec = disclaimerFooterSpec(mode);
  const small = useRegular().type.bodySmall; // a screen with no Calm design keeps its words for a person in Calm (STORY-129)
  return (
    <Text testID="disclaimer-footer" style={{ color: c[spec.colorRole], ...asText(mode === 'standard' ? small : spec.textStyle), ...(mode === 'doctor' ? textFamily : null), fontWeight: String(spec.textStyle.weight) as '400', paddingTop: spec.spaceAbove, paddingBottom: spec.spaceBelow }}>
      {t(DISCLAIMER_KEY)}
    </Text>
  );
}
