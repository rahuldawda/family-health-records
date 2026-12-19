import { Stack } from 'expo-router';
import { getLocales } from 'expo-localization';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';

// Device language comes from expo-localization; en-XA (pseudo-locale) is set per app in the smoke test.
const i18n = createI18n({ locale: getLocales()[0]?.languageTag ?? 'en', isDev: __DEV__ });

export default function RootLayout() {
  return (
    <I18nextProvider i18n={i18n.instance}>
      <Stack screenOptions={{ headerShown: false }} />
    </I18nextProvider>
  );
}
