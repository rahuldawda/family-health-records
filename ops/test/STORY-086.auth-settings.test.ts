// STORY-086 AC9: Auth never takes an address that Google has not verified for a verified one. Two places decide that: config.toml (local and CI) and
// the hosted project's "Confirm email", which a deploy never pushes and therefore reads.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { checkAuthSettings } from '../deploy-smoke.ts';
import { readRepoFile } from './helpers/workflow.ts';

const base = 'http://supabase.test';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const ask = (f: () => Promise<Response>) => {
  const fetch = vi.fn(f);
  return { fetch, result: checkAuthSettings({ baseUrl: base, publishableKey: 'sb_publishable_test', fetch: fetch as unknown as typeof globalThis.fetch }) };
};

describe('STORY-086 AC9 the hosted Auth setting is read after each deploy', () => {
  it('STORY-086 AC9 passes when Auth says mailer_autoconfirm is false, with one request that carries only the public key', async () => {
    const { fetch, result } = ask(async () => json({ mailer_autoconfirm: false }));
    expect(await result).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${base}/auth/v1/settings`);
    expect(init.method ?? 'GET').toBe('GET');
    expect(init.headers).toEqual({ apikey: 'sb_publishable_test' });
  });

  it('STORY-086 AC9 passes when Auth also says that passkeys are off', async () => {
    expect(await ask(async () => json({ mailer_autoconfirm: false, passkeys_enabled: false })).result).toEqual({ ok: true });
  });

  it.each([
    ['true', () => json({ mailer_autoconfirm: true })],
    ['passkeys switched on', () => json({ mailer_autoconfirm: false, passkeys_enabled: true })],
    ['something else about passkeys', () => json({ mailer_autoconfirm: false, passkeys_enabled: 'no' })],
    ['nothing about it', () => json({})],
    ['a word for it', () => json({ mailer_autoconfirm: 'false' })],
    ['null', () => json(null)],
    ['no JSON', () => new Response('<html>', { status: 200 })],
    ['an error', () => json({ mailer_autoconfirm: false }, 500)],
  ])('STORY-086 AC9 fails when Auth answers with %s', async (_name, answer) => {
    expect(await ask(async () => answer()).result).toEqual({ ok: false, code: 'auth_settings' });
  });

  it('STORY-086 AC9 says network when Auth cannot be reached', async () => {
    expect(await ask(async () => { throw new TypeError('fetch failed'); }).result).toEqual({ ok: false, code: 'network' });
  });

  it.each([[false, 'ok', 0], [true, 'error:auth_settings', 1]])('STORY-086 AC9 the deploy check itself asks for it: mailer_autoconfirm %s ends with "%s"', async (autoconfirm, line, status) => {
    const server = createServer((req, res) => {
      const [code, body] = req.url === '/rest/v1/rpc/ping' ? [200, 1] : req.url === '/auth/v1/settings' ? [200, { mailer_autoconfirm: autoconfirm }] : [401, {}];
      res.writeHead(code as number, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      const child = spawn(process.execPath, [resolve(import.meta.dirname, '..', 'deploy-smoke.ts')], {
        env: { PATH: process.env.PATH ?? '', SUPABASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' },
      });
      let out = '';
      child.stdout.on('data', (d: Buffer) => { out += d.toString(); });
      const code = await new Promise((done) => child.on('close', done));
      expect([out.trim(), code]).toEqual([line, status]);
    } finally {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    }
  });
});

describe('STORY-086 AC9 the local and CI project has the same setting', () => {
  it('STORY-086 AC9 config.toml asks for confirmed addresses, and the email provider stays off', () => {
    const section = /^\[auth\.email\]\n([\s\S]*?)(?=^\[)/m.exec(readRepoFile('backend/supabase/config.toml'))![1]!;
    expect(section).toMatch(/^enable_confirmations = true$/m);
    expect(section).toMatch(/^enabled = false$/m);
  });
});
