// node --test scripts/ci/telemetry-trap.test.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { HOSTS, listen } from './telemetry-trap.mjs';

test('the trap lists the PostHog host seen in the sandbox and counts a connection, without reading its bytes', async () => {
  assert.ok(HOSTS.includes('eu.i.posthog.com'));
  const file = join(mkdtempSync(join(tmpdir(), 'trap-')), 'count');
  const servers = await listen(file, 0);
  assert.equal(readFileSync(file, 'utf8'), '');
  const { port } = servers[0].address();
  await new Promise((res) => { const c = connect(port, '127.0.0.1', () => { c.write('secret-body'); c.on('close', res); c.on('error', res); }); });
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(readFileSync(file, 'utf8'), 'connection\n');
  servers.forEach((s) => s.close());
});
