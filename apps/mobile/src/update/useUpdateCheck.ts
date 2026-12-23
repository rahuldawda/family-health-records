// STORY-089: the update check's real adapters, mounted by app/index.tsx. It needs the native modules.
// It asks on app start and on every return to the front; core keeps it to one request a day. The saved state holds versions and a time, nothing about the person, and survives sign-out.
import { useEffect } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as SecureStore from 'expo-secure-store';
import { createUpdateCheck, LATEST_RELEASE_URL } from '@fhr/core';
import { appInfo } from '../../modules/fhr-app-info/index.ts';
import { watchOnline } from '../online.ts';
import { attachAppInfo } from './installed-version.ts';
import { updateStore } from './store.ts';

const KEY = 'fhr_update';
// The test build asks a local mock; the literal flag lets Metro drop that address from every other build (ops/test/STORY-089).
const API_URL = process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? 'http://10.0.2.2:54992/__fhr_e2e/update/releases/latest' : LATEST_RELEASE_URL;

attachAppInfo(appInfo);
let connected = true;
updateStore.attach(createUpdateCheck({
  installedVersion: appInfo.versionName() ?? '',
  fetchFn: (input, init) => fetch(input, init),
  now: () => Date.now(),
  store: { get: () => SecureStore.getItemAsync(KEY), set: (value) => SecureStore.setItemAsync(KEY, value) },
  online: () => connected,
  apiUrl: API_URL,
}));

export function useUpdateCheck(): void {
  const { t } = useTranslation();
  useEffect(() => {
    let told = false;
    void updateStore.refresh();
    // only when the answer changes: the phone reports many network events, and after a failed check each call to refresh asks GitHub again
    const stopOnline = watchOnline((online) => { if (online === connected) return; connected = online; void updateStore.refresh(); });
    const front = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      updateStore.reveal(); // an answer that came while Home was on screen
      void updateStore.refresh();
      // the browser was in front when the words appeared: TalkBack hears them once on the way back
      if (!told && updateStore.view().download === 'started') { told = true; AccessibilityInfo.announceForAccessibility(t('update.next')); }
    });
    return () => { stopOnline(); front.remove(); };
  }, [t]);
}
