// The app's real adapters, built once. Imported only by the app root (never by unit tests): it needs the native modules and the
// EXPO_PUBLIC_* values, which Metro inlines only when read as literal `process.env.EXPO_PUBLIC_*` expressions.
import { Directory } from 'expo-file-system';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { CONSENT_VERSIONS, createBackend, createDisclaimerAck, createExportSource, createFamilyApi, createSignExport, createSummaryApi, log, offlineLog, type KnownGroup } from '@fhr/core';
import { createDeviceAuth } from './device-auth.ts';
import { withoutCacheOption } from './plain-get-fetch.ts';
import type { SafApi } from './export-sink.ts';
import { fileSystemPort, offlineDir, secureStorePort } from './offline/adapters.ts';
import { createEmergencyStore, type EmergencyStore } from './offline/emergency-store.ts';
import { createOfflineLocal } from './offline/offline-local.ts';
import { createOfflineSession } from './offline/offline-session.ts';
import { createAckLocal } from './disclaimer/ack-store.ts';
import { createMobileGoogleAdapter } from './google.ts';
import { allowedInviteOrigins } from './invite-origins.ts';
import { qrScanner } from '../modules/fhr-qr-scanner/index.ts';
import { setSecure } from '../modules/fhr-secure-window/index.ts';
import { createSecureWindow } from './secure-window.ts';
import { supabase } from './supabase.ts';

export const inviteOrigins = allowedInviteOrigins({ webOrigin: process.env.EXPO_PUBLIC_WEB_ORIGIN, e2e: process.env.EXPO_PUBLIC_E2E_STANDIN });

// The delete-account page is opened only on the validated https web origin (never the raw env value, never the E2E http origin).
const webHttps = inviteOrigins.find((o) => o.startsWith('https://'));
export const DELETE_PAGE_URL = webHttps ? `${webHttps}/delete-account` : null;

export const backend = createBackend({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
});
export const familyApi = createFamilyApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  startupTimeoutMs: 10_000, // STORY-051: a start never waits for ever on a half-up network (the same 10 s as the invite preview)
});
/** S5-B8 (STORY-028): the Home summary's read (chart_values by POST, and two counts-only reads); nothing is kept on the phone. */
export const summaryApi = createSummaryApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
});
/** STORY-087: reads, signed links and file downloads of the data export, as the signed-in account. */
export const exportSource = (scope: 'mine' | 'family') => createExportSource({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  // core asks for `cache: 'no-store'` on the file download; React Native's fetch would add `_=<time>` to the signed link and break its signature (plain-get-fetch.ts)
  fetchFn: withoutCacheOption((input, init) => fetch(input, init)),
}, async () => (await supabase.auth.getSession()).data.session?.access_token ?? null, scope === 'family' ? createSignExport() : undefined);
/** The system "Save to" folder picker (Storage Access Framework): no default shared folder, no storage permission. */
export const saf: SafApi = { pickDirectory: async () => Directory.pickDirectoryAsync() };
export const google = createMobileGoogleAdapter();
export const secureWindow = createSecureWindow({ preventScreenCaptureAsync: () => setSecure(true), allowScreenCaptureAsync: () => setSecure(false) });
export { qrScanner, supabase };

export const deviceAuth = (prompt: { message: string; cancelLabel: string }) => createDeviceAuth(LocalAuthentication, prompt);

const LOCK_KEY = 'fhr_applock';
export const lockPreference = {
  async load(): Promise<boolean> { try { return (await SecureStore.getItemAsync(LOCK_KEY)) === '1'; } catch { return true; /* fail closed */ } },
  async save(on: boolean): Promise<void> { await SecureStore.setItemAsync(LOCK_KEY, on ? '1' : '0'); },
};

// The group this phone knew when the person last used it (STORY-069 AC2): two ids and a time, no names, no health data. The phone compares it with what the server
// says on the next sync. Unreadable or half-written is "nothing recorded", which only means the next sync records it again.
const LEFTOVER_KEY = 'fhr.export-unfinished';
/** STORY-087: the export file that may be half written (a file name only); it outlives sign-out on purpose. */
export const exportLeftover = {
  read: (): Promise<string | null> => SecureStore.getItemAsync(LEFTOVER_KEY),
  write: (name: string): Promise<void> => SecureStore.setItemAsync(LEFTOVER_KEY, name),
  clear: (): Promise<void> => SecureStore.deleteItemAsync(LEFTOVER_KEY),
};
const GROUP_KEY = 'fhr_group';
export const groupStore = {
  async load(): Promise<KnownGroup | null> {
    try {
      const raw = await SecureStore.getItemAsync(GROUP_KEY);
      const v: unknown = raw ? JSON.parse(raw) : null;
      if (typeof v !== 'object' || v === null) return null;
      const { accountId, groupId, since } = v as Record<string, unknown>;
      return typeof accountId === 'string' && typeof groupId === 'string' && typeof since === 'string' ? { accountId, groupId, since } : null;
    } catch { return null; }
  },
  async save(k: KnownGroup): Promise<void> { await SecureStore.setItemAsync(GROUP_KEY, JSON.stringify(k)); },
  async clear(): Promise<void> { await SecureStore.deleteItemAsync(GROUP_KEY); },
};

/** The look and the own profile id an offline cold start needs (security conditions d and e); wiped with the copy. */
export const offlineLocal = createOfflineLocal(secureStorePort);

/** The disclaimer step (S5-B5): its queued acknowledgement and the memory of a confirmed one, in secure storage; both are removed at every way out of the account (`ackLocal.clear`). */
export const ackLocal = createAckLocal(secureStorePort);
export const disclaimerAck = createDisclaimerAck({
  version: CONSENT_VERSIONS.disclaimer,
  readQueue: ackLocal.readQueue,
  writeQueue: ackLocal.writeQueue,
  removeQueue: ackLocal.removeQueue,
  localFlag: ackLocal.localFlag,
  token: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  read: (token, account, version) => familyApi.myDisclaimerAcks(token, account, version),
  send: (token, version) => familyApi.recordDisclaimerAck(token, version),
  now: () => new Date().toISOString(),
  log: () => log('disclaimer.ack'),
});

/** The encrypted offline copy of the emergency cards and the session that starts and ends it (S5-B3). Null when the no-backup folder cannot be found: the app then keeps no offline copy at all (fail closed). */
export const offlineRuntime: Promise<{ store: EmergencyStore; session: ReturnType<typeof createOfflineSession> } | null> = offlineDir().then(async (dir) => {
  const { openSqlCipherCards } = await import('./offline/sqlite-adapter.ts');
  const store = createEmergencyStore({ dir, fs: fileSystemPort, secure: secureStorePort, randomBytes: (n) => Crypto.getRandomBytes(n), openCards: openSqlCipherCards, log: offlineLog, trace: (e) => offlineLog(e), now: () => new Date() });
  return { store, session: createOfflineSession({ store, local: offlineLocal, log: (e) => offlineLog(e) }) };
}).catch(() => null);
