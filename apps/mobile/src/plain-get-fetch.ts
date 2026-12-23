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
