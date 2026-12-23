// One line saying what the app did with an incoming link, for the E2E build only (AppRoot calls it inside a literal
// `process.env.EXPO_PUBLIC_E2E_STANDIN === '1'` test, so Metro strips it from every other build). It names the origin, the path and the
// reason a link was not accepted. It never contains the token or any part of the fragment or query.
import { log, parseInviteLink } from '@fhr/core';

/** Why a link was or was not accepted, as a code only (a-z, 0-9, _): safe for the logger, which drops origins, paths and anything else. */
export function linkReason(url: string, allowedOrigins: readonly string[]): string {
  let reason = 'ok';
  try {
    const u = new URL(url);
    if (!parseInviteLink(url, { allowedOrigins })) {
      if (!allowedOrigins.includes(u.origin)) reason = 'origin_not_allowed';
      else if (u.pathname !== '/join') reason = 'path_not_join';
      else if (!new URLSearchParams(u.hash.replace(/^#/, '')).has('t')) reason = u.search.includes('t=') ? 'token_in_query_only' : 'no_fragment_token';
      else reason = 'token_not_43_base64url';
    }
  } catch { reason = 'not_a_url'; }
  return reason;
}

/** Logs why a link was or was not accepted: one event and one registered code (no origin, path or token). Literals only, so the registry rule can check them. */
export function logLink(url: string, allowedOrigins: readonly string[]): void {
  switch (linkReason(url, allowedOrigins)) {
    case 'origin_not_allowed': log('link_received', { errorCode: 'origin_not_allowed' }); break;
    case 'path_not_join': log('link_received', { errorCode: 'path_not_join' }); break;
    case 'token_in_query_only': log('link_received', { errorCode: 'token_in_query_only' }); break;
    case 'no_fragment_token': log('link_received', { errorCode: 'no_fragment_token' }); break;
    case 'token_not_43_base64url': log('link_received', { errorCode: 'token_not_43_base64url' }); break;
    case 'not_a_url': log('link_received', { errorCode: 'not_a_url' }); break;
    default: log('link_received', { errorCode: 'ok' });
  }
}

/** Where a link came from, and when boot was done: codes only. After a lost link these lines say which part lost it (no line: JavaScript never got it). */
export function logStep(step: 'event' | 'native' | 'initial' | 'boot_done'): void {
  switch (step) {
    case 'event': log('link_source_event', {}); break;
    case 'native': log('link_source_native', {}); break;
    case 'initial': log('link_source_initial', {}); break;
    default: log('link_boot_done', {});
  }
}

export function describeLink(kind: 'initial' | 'event', url: string, allowedOrigins: readonly string[]): string {
  let origin = 'unparsable';
  let path = '-';
  let reason = 'ok';
  try {
    const u = new URL(url);
    origin = u.origin === 'null' ? `${u.protocol}//${u.host}` : u.origin;
    path = u.pathname;
    if (!parseInviteLink(url, { allowedOrigins })) {
      if (!allowedOrigins.includes(u.origin)) reason = 'origin_not_allowed';
      else if (u.pathname !== '/join') reason = 'path_not_join';
      else if (!new URLSearchParams(u.hash.replace(/^#/, '')).has('t')) reason = u.search.includes('t=') ? 'token_in_query_only' : 'no_fragment_token';
      else reason = 'token_not_43_base64url';
    }
  } catch { reason = 'not_a_url'; }
  return `link: received kind=${kind} origin=${origin} path=${path} parsed=${reason}`;
}
