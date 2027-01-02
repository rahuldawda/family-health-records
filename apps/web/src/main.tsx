import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { CONSENT_VERSIONS, createBackend, createDisclaimerAck, createExportSource, createFamilyApi, createSignExport, createSummaryApi, createSessionManager, log } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { App } from './App.tsx';
import { followOtherTabs } from './appearance.ts';
import { followSidebarInOtherTabs } from './sidebar-state.ts';
import { CrashProbe } from './e2e-crash.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { createGoogleFactory } from './google-port.ts';
import { takeGoogleReturn } from './google-redirect.ts';
import { createAckQueueStore } from './disclaimer-store.ts';
import { keepPlaceOnBack } from './router.ts';
import { createSessionStore } from './session-store.ts';
import { applyTokens } from './tokens-css.ts';
import './colours.css';
import { endReportVisit } from './reports/visit.ts';
import './styles.css';
import { stopDownloads } from './reports/save-report.ts';
import './look.css';
import './compact.css';
import './phone.css';
import './calm.css';
import './look-check.css';

applyTokens(document.documentElement);
followOtherTabs();
followSidebarInOtherTabs();
keepPlaceOnBack();

// The invite token and any Google return value are read from the address, then removed from it BEFORE anything else runs (before
// the first render and before any request), so they cannot reach history, a screenshot or a Referer.
const INVITE_TOKEN = /^[A-Za-z0-9_-]{43}$/;
function takeInviteToken(): string | null {
  if (location.pathname !== '/join') return null;
  const t = new URLSearchParams(location.hash.slice(1)).get('t');
  history.replaceState(null, '', '/join');
  return t && INVITE_TOKEN.test(t) ? t : null;
}
const initialInviteToken = takeInviteToken();
// Clear the hash first whenever it looks like a Google return, keeping the value in a local variable (L1).
const returnedHash = /(^|[#&])(id_token|error|state)=/.test(location.hash) ? location.hash : '';
if (returnedHash) history.replaceState(null, '', location.pathname);
const googleReturn = returnedHash ? takeGoogleReturn(returnedHash, sessionStorage) : null;

const backend = createBackend({ url: import.meta.env.VITE_SUPABASE_URL ?? '', publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '' });
// Reads of the family are never kept in the browser's HTTP cache (so offline never answers from it, and nothing of a person stays there). Set here, not in core: React Native's fetch turns `no-store` into a `_=` query parameter, which PostgREST rejects.
const family = createFamilyApi({ url: import.meta.env.VITE_SUPABASE_URL ?? '', publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '', fetchFn: (input, init) => fetch(input, { ...init, cache: 'no-store' }) });
// S5-B8: the Home summary's read (chart_values by POST, and two counts-only reads); nothing is kept in the browser.
const summary = createSummaryApi({ url: import.meta.env.VITE_SUPABASE_URL ?? '', publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '', fetchFn: (input, init) => fetch(input, { ...init, cache: 'no-store' }) });
const store = createSessionStore(localStorage);
const manager = createSessionManager({
  store,
  refresh: (rt) => backend.refresh(rt),
  // The server ends a session with the access token; the refresh token is what stops working afterwards.
  // L6: getAccessToken() refreshes an expired access token first, so the logout call is authorised and really ends the server session.
  revoke: async () => { const token = await manager.getAccessToken(); if (token) await backend.logout(token); },
  revokeLate: (s) => backend.logout(s.accessToken),
  now: () => Date.now(),
  // The web keeps no health data in the browser (ADR-006 item 8): a download still on its way is stopped and a report held in memory is dropped (sign-out, deletion, a refused session).
  wipeCache: async () => { stopDownloads(); endReportVisit(); },
});
// The disclaimer step (S5-B5): the acknowledgement is queued in localStorage (one key, removed with the session) and sent when there is a connection.
const disclaimer = createDisclaimerAck({
  version: CONSENT_VERSIONS.disclaimer,
  ...createAckQueueStore(localStorage),
  token: () => manager.getAccessToken(),
  read: (token, account, version) => family.myDisclaimerAcks(token, account, version),
  send: (token, version) => family.recordDisclaimerAck(token, version),
  now: () => new Date().toISOString(),
  log: () => log('disclaimer.ack'),
});
// The owner's family export signs its links in batches with `sign-export`; the own export keeps `sign-download`.
const exportSource = (scope: 'mine' | 'family') => createExportSource({ url: import.meta.env.VITE_SUPABASE_URL ?? '', publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '' }, () => manager.getAccessToken(), scope === 'family' ? createSignExport() : undefined);
const google = createGoogleFactory({
  clientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID ?? '',
  redirectUri: `${location.origin}/`,
  store: sessionStorage,
  navigate: (url) => location.assign(url),
});

const i18n = createI18n({ locale: navigator.language, isDev: import.meta.env.DEV });
// WCAG 3.1.1: the page language is the language actually shown (the one i18next resolved), not the
// browser's: a hi-IN browser sees English until the Hindi catalogue ships, so the page stays "en".
document.documentElement.lang = i18n.instance.resolvedLanguage ?? 'en';

// Render synchronously so the screen is in the DOM before the load event (no empty first paint).
flushSync(() => {
  // React prints a caught render error with console.error by default, with its message: the error boundary is the only place that reports, and it reports a code (STORY-096 AC4).
  createRoot(document.getElementById('root')!, { onCaughtError: () => {}, onUncaughtError: () => {}, onRecoverableError: () => {} }).render(
    <StrictMode>
      <I18nextProvider i18n={i18n.instance}>
        <ErrorBoundary>
        {import.meta.env.VITE_E2E_STANDIN === '1' ? <CrashProbe /> : null}
        <App s={{ backend, family, summary, exportSource, manager, disclaimer, google, initialInviteToken, googleReturn, origin: location.origin }} />
        </ErrorBoundary>
      </I18nextProvider>
    </StrictMode>,
  );
});
