// CI-only (see guard.sh). Terminates TLS for accounts.google.com and forwards to the stand-in OIDC provider.
// Inside the proxy container BIND is 0.0.0.0 (a private Docker network); run on a host it must be the Docker bridge address.
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
const dir = process.argv[2];
const { UPSTREAM_HOST = '127.0.0.1', UPSTREAM_PORT = '54990', BIND = '' } = process.env;
if (!dir || !BIND) { console.error('usage: BIND=<bridge address> [UPSTREAM_HOST=..] node tls-proxy.mjs <pki-dir>'); process.exit(2); }
https
  .createServer({ key: fs.readFileSync(`${dir}/leaf.key`), cert: fs.readFileSync(`${dir}/leaf.pem`) }, (req, res) => {
    const up = http.request({ host: UPSTREAM_HOST, port: Number(UPSTREAM_PORT), path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    up.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(up);
  })
  .listen(443, BIND, () => console.log(`standin tls proxy on ${BIND}:443`));
