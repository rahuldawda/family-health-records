import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { getLocales } from 'expo-localization';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';
import { color } from '@fhr/ui';
import { ErrorBoundary } from '../src/ErrorBoundary.tsx';
import { hardenLogging } from '../src/log-hardening.ts';

// Before the first render: in a release build only one JSON code line may reach the system log, and an uncaught error is logged as a code (STORY-096 AC4).
hardenLogging(__DEV__);

// Device language comes from expo-localization; en-XA (pseudo-locale) is set per app in the smoke test.
const i18n = createI18n({ locale: getLocales()[0]?.languageTag ?? 'en', isDev: __DEV__ });

export default function RootLayout() {
  const c = color[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n.instance}>
        {/* "auto" flips the status-bar icons with the system theme. */}
        <StatusBar style="auto" />
        <ErrorBoundary>
        {/* The surface colour behind every screen avoids a light flash in dark mode. */}
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.surface } }} />
        </ErrorBoundary>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
