// first, so the link listener is registered when the route files load, before any screen mounts
import '../src/early-links.ts';
import { Stack } from 'expo-router';
import { getLocales } from 'expo-localization';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';
import { AppearanceProvider, AppearanceState, AppearanceStatusBar, useColors } from '../src/appearance.tsx';
import { ErrorBoundary } from '../src/ErrorBoundary.tsx';
import { StatusBarShade } from '../src/StatusBarShade.tsx';

// Device language comes from expo-localization; en-XA (pseudo-locale) is set per app in the smoke test.
const i18n = createI18n({ locale: getLocales()[0]?.languageTag ?? 'en', isDev: __DEV__ });

/** The screens, on the surface of the colours in effect. */
function Screens() {
  const c = useColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.surface } }} />;
}

/** The test build's marker, just below the status bar. The id comes from the caller, behind the test switch. */
function PlacedAppearanceState({ id }: { id: string }) {
  return <AppearanceState id={id} top={useSafeAreaInsets().top} />;
}

export default function RootLayout() {
  return (
    // Outside everything that draws, so the first screen already has the saved colours (STORY-102).
    <AppearanceProvider>
      <SafeAreaProvider>
        <I18nextProvider i18n={i18n.instance}>
          <AppearanceStatusBar />
          <ErrorBoundary>
          {/* The surface colour behind every screen avoids a light flash in dark mode. */}
          <Screens />
          </ErrorBoundary>
          <StatusBarShade />
          {process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? <PlacedAppearanceState id="appearance-state" /> : null}
        </I18nextProvider>
      </SafeAreaProvider>
    </AppearanceProvider>
  );
}
