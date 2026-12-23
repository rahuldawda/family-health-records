// STORY-089 (qa-lead): a local stand-in for GitHub's "latest release" endpoint, for the Android flows only. Invented data, no dependencies.
//   node e2e/support/update-mock.ts            listens on 54992 (the emulator reaches it at 10.0.2.2:54992)
//   GET  /__fhr_e2e/update/releases/latest     what the app asks (the E2E build only)
//   POST /__control?mode=none|release&v=X.Y.Z  what the next answers are; also empties the request log. mode=none answers 404, "no release yet".
//   GET  /__log                                 the app's requests since the last control call: method, address and header names with values
import { createServer } from 'node:http';

export const UPDATE_MOCK_PORT = 54992;
const REPO = 'https://github.com/rahuldawda/family-health-records';
let release: string | null = null;
let seen: Array<{ method: string; url: string; headers: Record<string, unknown> }> = [];

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://mock');
  const send = (status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (url.pathname === '/__control' && req.method === 'POST') {
    const v = url.searchParams.get('v');
    release = url.searchParams.get('mode') === 'release' && v && /^\d+\.\d+\.\d+$/.test(v) ? v : null;
    seen = [];
    return send(200, { release });
  }
  if (url.pathname === '/__log') return send(200, seen);
  if (url.pathname === '/__fhr_e2e/update/releases/latest') {
    seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers });
    if (!release) return send(404, { message: 'Not Found' });
    const name = `family-health-records-${release}.apk`;
    return send(200, { tag_name: `v${release}`, draft: false, prerelease: false, assets: [{ name, browser_download_url: `${REPO}/releases/download/v${release}/${name}` }] });
  }
  return send(404, {});
}).listen(UPDATE_MOCK_PORT, '0.0.0.0');
