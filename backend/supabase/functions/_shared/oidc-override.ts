// Test-only override of the Google signing-key URL (STORY-085, security addendum 6). The only override is FHR_TEST_OIDC_JWKS_URL;
// the issuer is always Google's. The override is refused unless it is http:// on loopback, a private address or
// host.docker.internal, so a stray setting in production can never make a public host the source of signing keys.
// Pure (no Deno globals) so Node can unit-test it.
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isAllowedHost(host: string): boolean {
  if (host === 'localhost' || host === 'host.docker.internal' || host === '[::1]') return true;
  const m = IPV4.exec(host);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number) as [number, number, number, number];
  if ([a, b, c, d].some((x) => x > 255)) return false;
  if (a === 127) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export function isAllowedJwksOverride(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'http:') return false;
  if (u.username !== '' || u.password !== '') return false;
  return isAllowedHost(u.hostname);
}
