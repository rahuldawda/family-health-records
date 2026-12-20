// E2E build only (EXPO_PUBLIC_E2E_STANDIN=1, SLICE2_ACCEPTANCE sections 6 and 7). Asks the stand-in OIDC provider on the host
// (10.0.2.2 from the emulator) for an ID token instead of Google. src/google.ts requires this file only when the flag is set, so Metro
// prunes it from every other build; scripts/ci/check-no-standin-in-artefacts.ts fails a release or deploy artefact that still contains it.
const BASE = 'http://10.0.2.2:54990';

export async function requestIdTokenFromStandin(hashedNonce: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(`${BASE}/token?nonce=${encodeURIComponent(hashedNonce)}`);
  if (res.status === 400) throw new Error('cancelled'); // the stand-in answers 400 {error:'cancelled'} for the "cancel" identity
  if (!res.ok) throw new Error('failed');
  return ((await res.json()) as { id_token: string }).id_token;
}

/** Handles fhr-e2e://identity?name=<name>: tells the stand-in who signs in next. Returns true when the URL was one of ours. */
export async function handleStandinLink(url: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const m = /^fhr-e2e:\/\/identity\?name=([A-Za-z0-9_-]+)$/.exec(url);
  if (!m) return false;
  await fetchImpl(`${BASE}/__identity`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: m[1] }) });
  return true;
}
