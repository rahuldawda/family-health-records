import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { DISCLAIMER_KEY, disclaimerFooterSpec } from '@fhr/ui';
import { useColors } from './kit.tsx';

/** The disclaimer footer (STORY-090, NAVIGATION 11.3): one Text, last in the scrolling content. It takes the system font scale, has no line limit and no fixed height. */
export function DisclaimerFooter({ mode = 'standard' }: { mode?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  const c = useColors();
  const spec = disclaimerFooterSpec(mode);
  return (
    <Text testID="disclaimer-footer" style={{ color: c[spec.colorRole], fontSize: spec.textStyle.size, lineHeight: spec.textStyle.lineHeight, fontWeight: String(spec.textStyle.weight) as '400', paddingTop: spec.spaceAbove, paddingBottom: spec.spaceBelow }}>
      {t(DISCLAIMER_KEY)}
    </Text>
  );
}
