// React Native's fetch (whatwg-fetch 3.6.20, fetch.js:397-410) turns `cache: 'no-store'` or `'no-cache'` on a GET into a `_=<time>` query parameter. PostgREST rejects that as an unknown column (#99), and a signed
// download link no longer matches its signature once a query parameter is added (S3-style signatures cover the query string). Core keeps `cache: 'no-store'` for the browser, where it keeps a download out of the HTTP
// cache; on Android the network client has no disk cache at all (modules/fhr-http-cache), so the option has nothing to do there and is dropped before RN's fetch sees it.
export function withoutCacheOption(inner: typeof fetch): typeof fetch {
  return ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    if (!init || !('cache' in init)) return inner(input, init);
    const { cache: _dropped, ...rest } = init;
    void _dropped;
    return inner(input, rest);
  }) as typeof fetch;
}

// STORY-051: React Native's Android client has no timeout, so a half-up network can leave a request (a token refresh among them) pending for ever, and every `getSession` behind it. The request is aborted after `ms`,
// headers or body; the auth library reads that as a network failure and keeps the stored session.
export function withRequestLimit(inner: typeof fetch, ms: number): typeof fetch {
  return ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), ms); // not cleared: the body is read after this resolves, and aborting a finished request does nothing
    return inner(input, { ...init, signal: stop.signal });
  }) as typeof fetch;
}

// STORY-051: auth-js 2.120.1 deletes the stored session on every refresh failure it does not retry (it retries only a failed request and 500-504 or 520-530), so a 429, a captive portal page or a gateway's 4xx
// would sign the person out and wipe the saved emergency cards. Only a new session, or Auth naming the session as gone, may reach the library; any other answer to a refresh is thrown as a failed request.
const SESSION_GONE = new Set(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'user_banned']); // auth-js 2.120.1 error-codes.d.ts

export function keepSessionUnlessRefused(inner: typeof fetch): typeof fetch {
  return (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const res = await inner(input, init);
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes('/auth/v1/token?grant_type=refresh_token')) return res;
    const text = await res.text();
    let body: Record<string, unknown> = {};
    try { const j: unknown = JSON.parse(text); if (typeof j === 'object' && j !== null) body = j as Record<string, unknown>; } catch { /* not JSON */ }
    const renewed = res.ok && typeof body.access_token === 'string' && typeof body.refresh_token === 'string';
    const gone = !res.ok && res.status < 500 && res.status !== 429 && [body.code, body.error_code].some((c) => typeof c === 'string' && SESSION_GONE.has(c));
    if (!renewed && !gone) throw new TypeError('session refresh not answered');
    return new Response(text, { status: res.status, headers: res.headers });
  }) as typeof fetch;
}
