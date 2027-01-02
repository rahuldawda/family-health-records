import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { size, space } from '@fhr/ui';
import { CardFace } from '../emergency/CardFace.tsx';
import { Screen, Title, useColors, useScale } from '../kit.tsx';
import { Text } from '../text.tsx';

const CARD = { width: 220, height: 139, radius: 16, at: [145, 61, 86] } as const;

/** What stands before the app opens (sign-in, an invite, the lock), in the look: the app's name, the blank card, one line and what goes with it (docs/design/look/components.md sections 6 and 9). The blank card shows nobody's details. */
export function Outside({ title, titleId, titleFocus, children, footer, onPrivacy, bare }: { title: string; titleId?: string; /** Read out again when it changes. */ titleFocus?: number; children?: ReactNode; footer: ReactNode; onPrivacy?: () => void; /** Without the app's name (the lock). */ bare?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const { height, fontScale } = useWindowDimensions();
  // the lock has no picture (`bare`); large text on a short phone: the line and the words come first, the picture goes
  const picture = !bare && height / (fontScale || 1) >= 480;
  return (
    <Screen
      center
      header={bare ? undefined : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', minHeight: size.target }}>
          <Text style={{ ...sc.body, color: c.ink, fontWeight: '500', flexShrink: 1 }}>{t('signin.welcome.title')}</Text>
          {onPrivacy ? (
            <Pressable testID="signin-privacy-link" accessibilityRole="button" accessibilityLabel={[t('look.outside.privacy'), t('signin.welcome.privacy')].join('. ')} onPress={onPrivacy} style={{ minHeight: size.target, minWidth: size.target, alignItems: 'flex-end', justifyContent: 'center' }}>
              <Text style={{ ...sc.body, color: c.ink2 }}>{t('look.outside.privacy')}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      footer={footer}
    >
      <View style={{ alignItems: 'center', paddingVertical: space[4] }}>
        {picture ? <CardFace small width={CARD.width} drawn={CARD.height} at={CARD.at} radius={CARD.radius}><View style={{ height: CARD.height - 3 }} /></CardFace> : null}
        <View style={{ alignSelf: 'stretch', marginTop: picture ? space[7] : 0 }}><Title outside testID={titleId} focusKey={titleFocus}>{title}</Title></View>
        {children ? <View style={{ alignItems: 'center', alignSelf: 'stretch', gap: space[2] }}>{children}</View> : null}
      </View>
    </Screen>
  );
}

/** A sentence under the line, in the middle; `quiet` in the lighter ink. */
export function Line({ children, testID, quiet, small, live }: { children: ReactNode; testID?: string; quiet?: boolean; small?: boolean; live?: boolean }) {
  const c = useColors();
  const sc = useScale();
  return <Text testID={testID} accessibilityLiveRegion={live ? 'polite' : undefined} style={{ ...(small ? sc.small : sc.body), color: quiet ? c.ink2 : c.ink, textAlign: 'center', maxWidth: small ? undefined : 320 }}>{children}</Text>;
}
