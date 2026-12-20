// The test-only override for where the Google signing keys are fetched from. A stray value in production must never be able
// to make a public host the source of signing keys, so it is honoured only for http:// on a loopback address, a private
// address or host.docker.internal (security addendum 6). Pure: no Deno globals, so Node can test it
// (packages/core/test/STORY-085.oidc-override.test.ts).

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isPrivateOrLoopbackV4(host: string): boolean {
  const m = IPV4.exec(host);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number) as [number, number, number, number];
  if ([a, b, c, d].some((n) => n > 255)) return false;
  if (a === 127) return true; // loopback 127.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  return false;
}

export function isAllowedJwksOverride(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'http:') return false;
  if (u.username !== '' || u.password !== '') return false;
  const host = u.hostname;
  return host === 'localhost' || host === '[::1]' || host === 'host.docker.internal' || isPrivateOrLoopbackV4(host);
}
