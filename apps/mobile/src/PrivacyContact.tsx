import { Linking, View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { privacyContact } from '@fhr/core';
import { space } from '@fhr/ui';
import { Body, Button, useColors, useScale } from './kit.tsx';
import { AtLeft } from './look-parts.tsx';

/** STORY-109: the name and email of the person who runs the app, from the two public build values (part of the app, so it shows offline too). */
export function PrivacyContact() {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const contact = privacyContact(process.env.EXPO_PUBLIC_PRIVACY_CONTACT_NAME, process.env.EXPO_PUBLIC_PRIVACY_CONTACT_EMAIL);
  if (!contact) return <Body testID="privacy-contact-not-set" muted>{t('common.contact.notSet')}</Body>;
  const text = [sc.body, { color: c.onSurface }];
  const write = (kind: 'outlined' | 'text') => <Button kind={kind} flush={kind === 'text'} tight={kind === 'text'} testID="privacy-contact-write" label={t('common.contact.write')} hint={contact.name} onPress={() => { void Linking.openURL(contact.mailto).catch(() => {}); }} />;
  return (
    <View testID="privacy-contact" style={{ marginBottom: space[4] }}>
      <Text testID="privacy-contact-name" selectable style={text}>{contact.name}</Text>
      <Text testID="privacy-contact-email" selectable style={text}>{contact.email}</Text>
      {/* No mail app: nothing happens, and the address above can still be read and copied. */}
      {sc.look ? <AtLeft>{write('text')}</AtLeft> : write('outlined')}
    </View>
  );
}
