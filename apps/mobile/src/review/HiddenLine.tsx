import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { useColors, useScale } from '../kit.tsx';

/** "Part of the row is hidden" under the block that says what was read (design section 147). Once shown, its place stays for this value, so nothing below moves back; while the row is whole it is neither seen nor read by TalkBack. */
export function HiddenLine({ hidden }: { hidden: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [kept, setKept] = useState(hidden);
  if (hidden && !kept) setKept(true);
  if (!kept && !hidden) return null;
  return (
    <Text testID="review-crop-hidden" accessibilityElementsHidden={!hidden} importantForAccessibility={hidden ? 'auto' : 'no-hide-descendants'}
      style={[sc.body, { color: c.onSurface, marginTop: space[2], opacity: hidden ? 1 : 0 }]}>{t('review.crop.hidden')}</Text>
  );
}
