// STORY-096 AC4, E2E build only (AppRoot requires this file inside the literal `process.env.EXPO_PUBLIC_E2E_STANDIN === '1'` test, so Metro strips it from every other build): reads the debug link that makes
// the app throw once, fhr-e2e://crash?message=<text>&code=<value> (both optional, percent-encoded), for the error boundary proof. It reads nothing and sends nothing.

/** The error a crash link asks for, or null when the link is not a crash link. The error is made as `Object.assign(new Error(message ?? 'synthetic crash'), code === undefined ? {} : { code })`. */
export function parseCrashLink(url: string): Error | null {
  const m = /^fhr-e2e:\/\/crash(?:\?(.*))?$/.exec(url);
  if (!m) return null;
  const q = new Map<string, string>();
  for (const kv of (m[1] ?? '').split('&')) {
    if (!kv) continue;
    const i = kv.indexOf('=');
    const k = i < 0 ? kv : kv.slice(0, i);
    let v = i < 0 ? '' : kv.slice(i + 1);
    try { v = decodeURIComponent(v); } catch { /* a bad escape is kept as it is */ }
    q.set(k, v);
  }
  const code = q.get('code');
  return Object.assign(new Error(q.get('message') ?? 'synthetic crash'), code === undefined ? {} : { code });
}
