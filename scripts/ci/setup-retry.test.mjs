// Self-test for e2e/support/setup-retry.ts against a stub of the local functions server. Run: node --test scripts/ci/setup-retry.test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { RUNTIME_500, sendSetup } from '../../e2e/support/setup-retry.ts';
import { summarise } from './flake-ledger.mjs';

const RETIRED = [500, RUNTIME_500];
let queue = [];
let seen = 0;
let url = '';
let server;
before(async () => {
  server = createServer((req, res) => {
    seen++;
    const [status, body] = queue.shift() ?? [200, { ok: true }];
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(body === null ? '' : typeof body === 'string' ? body : JSON.stringify(body));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/functions/v1/redeem-invite`;
});
after(() => server.close());

async function run(answers) {
  queue = [...answers];
  seen = 0;
  const lines = [];
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = (s, ...rest) => (String(s).includes('::warning') ? (lines.push(String(s)), true) : write(s, ...rest));
  try {
    const res = await sendSetup('redeem-invite', () => fetch(url, { method: 'POST', body: '{}' }));
    return { res, lines, seen };
  } finally {
    process.stderr.write = write;
  }
}

test('the runtime 500 is repeated once, annotated once, and the ledger counts it', async () => {
  const { res, lines, seen: n } = await run([RETIRED]);
  assert.equal(res.status, 200);
  assert.equal(n, 2);
  assert.equal(lines.length, 1);
  const [, title, message] = /^\n::warning title=([^:]+)::(.*)\n$/.exec(lines[0]);
  const s = summarise([{ id: 1, event: 'push', jobs: [{ name: 'functions', conclusion: 'success', annotations: [{ title, message, level: 'warning' }] }] }]);
  assert.equal(s.retries.get('worker-retired-setup'), 1);
});

test('a second runtime 500 is returned: one repeat, never a loop', async () => {
  const { res, lines, seen: n } = await run([RETIRED, RETIRED, RETIRED]);
  assert.equal(res.status, 500);
  assert.equal(n, 2);
  assert.equal(lines.length, 1);
  assert.deepEqual(await res.json(), RUNTIME_500);
});

test('every other answer fails at once: our own 500, a 503 (the function may have run), and look-alikes', async () => {
  for (const answer of [
    [500, { error: 'server_error' }],
    [500, { ...RUNTIME_500, error: 'server_error' }],
    [500, { code: 'WORKER_ERROR', message: 'Function exited due to an error (please check logs)' }],
    [500, 'Internal Server Error'],
    [500, null],
    [503, null],
    [503, RUNTIME_500],
    [502, RUNTIME_500],
    [409, { error: 'invite_used' }],
  ]) {
    const { res, lines, seen: n } = await run([answer]);
    assert.equal(res.status, answer[0]);
    assert.equal(n, 1, JSON.stringify(answer));
    assert.equal(lines.length, 0);
  }
});
