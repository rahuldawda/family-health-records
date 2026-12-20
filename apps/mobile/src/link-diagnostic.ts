// One line saying what the app did with an incoming link, for the E2E build only (AppRoot calls it inside a literal
// `process.env.EXPO_PUBLIC_E2E_STANDIN === '1'` test, so Metro strips it from every other build). It names the origin, the path and the
// reason a link was not accepted. It never contains the token or any part of the fragment or query.
import { parseInviteLink } from '@fhr/core';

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
