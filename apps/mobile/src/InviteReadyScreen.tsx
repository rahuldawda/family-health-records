import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { Body, Button, Screen, Title, useColors, BackButton } from './kit.tsx';
import { QR_LIGHT } from './QrCode.tsx';
import { asText, useRegular } from './regular-sizes.tsx';

export interface InviteReadyScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  link: string;
  /** 'YYYY-MM-DD'. */
  expiresOn: string;
  /** Draws the QR for exactly the value it is given (the link that is shown). */
  renderQr: (value: string) => ReactNode;
  /** Opens the system share sheet with `inviteShareText(link, t)`. */
  onShare: () => void;
  /** Absent where the list of open invites cannot be reached (STORY-110 AC16). */
  onSeeOpen?: () => void;
}

/** SI-8 Invite ready (Android): the QR, the link, when it expires, "Works once", "Share". */
export function InviteReadyScreen(p: InviteReadyScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <Screen
      header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined}
      footer={(
        <>
          <Button kind="primary" testID="invite-share" label={t('signin.ready.share')} onPress={p.onShare} />
          {p.onSeeOpen ? <Button kind="text" testID="invite-see-open" label={t('signin.ready.seeOpen')} onPress={p.onSeeOpen} /> : null}
        </>
      )}
    >
      <Title focus>{t('signin.ready.title')}</Title>
      <View testID="invite-qr" accessibilityRole="image" accessibilityLabel={t('signin.ready.qrAlt')} style={{ alignSelf: 'center', minWidth: 240, minHeight: 240, padding: 16, backgroundColor: QR_LIGHT, marginBottom: 16 }}>{p.renderQr(p.link)}</View>
      <Text testID="invite-link" selectable style={{ color: c.onSurface, ...asText(useRegular().type.bodySmall), marginBottom: 16 }}>{p.link}</Text>
      <Body testID="invite-expires">{t('signin.ready.expires', { date: formatDate(p.expiresOn) })}</Body>
      <Body testID="invite-once">{t('signin.ready.once')}</Body>
    </Screen>
  );
}
