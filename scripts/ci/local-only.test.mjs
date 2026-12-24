// The harness writes only to a database on this computer (e2e/support/local-only.ts). Nothing here connects anywhere: every address is a string.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertLocalDatabase, assertLocalEnv, assertLocalHttp, RULE } from '../../e2e/support/local-only.ts';

const ROOT = resolve(import.meta.dirname, '../..');
// The amendment amend-local-db-guard.mjs sets this to true when it puts the guard into the protected connectors.
const PROTECTED_CONNECTORS_GUARDED = true;
// amend-release-safety-sr.mjs sets this one to true when it puts the account check into resetSql and the address check into the export world.
const RESET_CHECKS_ACCOUNTS = false;

const machine = {
  env: {},
  interfaces: () => ({ lo: [{ address: '127.0.0.1' }], eth0: [{ address: '192.0.2.10' }], 'br-0123456789ab': [{ address: '172.22.0.1' }], docker0: [{ address: '172.17.0.1' }] }),
};
const db = (url, env = {}) => () => assertLocalDatabase(url, 'SUPABASE_DB_URL', { ...machine, env });
const pg = (host) => `postgresql://postgres:s3cret-word@${host}/postgres`;

test('loopback v4 and v6, localhost and the Docker bridge gateway are allowed', () => {
  for (const host of ['127.0.0.1:54322', '127.10.0.5', '[::1]:54322', 'localhost:54322', 'LocalHost', '172.22.0.1:54322', '172.17.0.1']) assert.doesNotThrow(db(pg(host)), host);
  assert.doesNotThrow(db('postgres://127.0.0.1'));
  assert.doesNotThrow(db('postgresql://postgres.pooler-dev:postgres@127.0.0.1:54329/postgres?sslmode=disable&connect_timeout=5'));
});

const refused = {
  'a hosted host': pg('db.abcdefghijklmnop.supabase.co:5432'),
  'a pooler host': 'postgresql://postgres.abcdefgh:s3cret-word@aws-0-ap-south-1.pooler.supabase.com:5432/postgres',
  'localhost as a part (suffix)': pg('localhost.example.com'),
  'localhost as a part (prefix)': pg('my-localhost'),
  'a loopback address as a part': pg('127.0.0.1.example.com'),
  'another machine of the network': pg('192.0.2.10'),
  'a private address that is not the bridge': pg('172.22.0.2'),
  'several hosts': pg('127.0.0.1:5432,db.example.com:5432'),
  'several hosts, both local': pg('127.0.0.1,localhost'),
  'a host= query parameter': `${pg('127.0.0.1')}?host=db.example.com`,
  'a hostaddr= query parameter': `${pg('127.0.0.1')}?sslmode=disable&hostaddr=192.0.2.1`,
  'an encoded host= parameter': `${pg('127.0.0.1')}?%68ost=db.example.com`,
  'a service= parameter': `${pg('127.0.0.1')}?service=prod`,
  'a # that moves the host for libpq': 'postgresql://127.0.0.1#@db.example.com/postgres',
  'a ? that moves the host for libpq': 'postgresql://127.0.0.1?@db.example.com/postgres',
  'two @': 'postgresql://a@127.0.0.1@db.example.com/postgres',
  'an encoded host': pg('%6cocalhost'),
  'no host': 'postgresql:///postgres',
  'keywords instead of a URL': 'host=127.0.0.1 dbname=postgres',
  'another scheme': 'https://127.0.0.1/postgres',
  'an empty value': '',
  'a missing URL': undefined,
};
test('everything else is refused, and the message names the rule and never the URL', () => {
  for (const [what, url] of Object.entries(refused)) {
    assert.throws(db(url), (e) => e.message.includes(RULE) && !/s3cret|example|supabase\.|192\.0\.2|postgres(ql)?:/.test(e.message), what);
  }
});

test('libpq environment that redirects the connection is refused', () => {
  for (const env of [{ PGHOSTADDR: '192.0.2.1' }, { PGSERVICE: 'prod' }]) assert.throws(db(pg('127.0.0.1'), env), /PGHOSTADDR or PGSERVICE/);
});

test('the HTTP side follows the same rule', () => {
  for (const url of ['http://127.0.0.1:54321', 'http://[::1]:54321', 'http://localhost:54321/functions/v1/x', 'http://172.22.0.1:25272/bucket/key?X-Amz-Signature=ab']) {
    assert.doesNotThrow(() => assertLocalHttp(url, 'SUPABASE_URL', machine), url);
  }
  for (const url of ['https://abcdefgh.supabase.co', 'http://localhost.example.com', 'http://127.0.0.1@db.example.com', 'ftp://127.0.0.1', 'not a url', undefined]) {
    assert.throws(() => assertLocalHttp(url, 'SUPABASE_URL', machine), (e) => e.message.includes(RULE) && !e.message.includes('example'), String(url));
  }
});

test('an entry point checks what it was given; nothing set means the local defaults', () => {
  assert.doesNotThrow(() => assertLocalEnv({}, machine));
  assert.throws(() => assertLocalEnv({ SUPABASE_DB_URL: pg('db.example.com') }, machine), /SUPABASE_DB_URL refused/);
  assert.throws(() => assertLocalEnv({ LOCAL_DB_URL: pg('db.example.com') }, machine), /LOCAL_DB_URL refused/);
  assert.throws(() => assertLocalEnv({ SUPABASE_URL: 'https://x.example.com' }, machine), /SUPABASE_URL refused/);
  assert.throws(() => assertLocalEnv({ VITE_SUPABASE_URL: 'https://x.example.com' }, machine), /VITE_SUPABASE_URL refused/);
  // set but empty is not the same as not set
  for (const name of ['SUPABASE_DB_URL', 'LOCAL_DB_URL', 'SUPABASE_URL', 'VITE_SUPABASE_URL']) {
    assert.throws(() => assertLocalEnv({ [name]: '' }, machine), new RegExp(`^Error: ${name} refused`), name);
  }
  const cli = fileURLToPath(new URL('../../e2e/support/local-only.ts', import.meta.url));
  const run = spawnSync('node', [cli], { encoding: 'utf8', env: { PATH: process.env.PATH, SUPABASE_DB_URL: pg('db.example.com') } });
  assert.equal(run.status, 1);
  assert.doesNotMatch(run.stderr + run.stdout, /s3cret|db\.example/);
  assert.equal(spawnSync('node', [cli], { env: { PATH: process.env.PATH, SUPABASE_DB_URL: pg('127.0.0.1:54322') } }).status, 0);
});

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const files = (dir) =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const harness = ['e2e', 'backend/supabase/functions/tests', 'ops/test', 'scripts/ci'].flatMap(files).filter((f) => !f.endsWith('local-only.test.mjs'));

test('every entry point of the harness runs the check before it connects', () => {
  for (const config of ['backend/supabase/vitest.int.config.ts', 'ops/vitest.int.config.ts']) assert.match(read(config), /setupFiles: \['[./]+e2e\/support\/local-only\.setup\.ts'\]/, config);
  assert.match(read('apps/web/playwright.config.ts'), /^assertLocalEnv\(\);/m);
  assert.match(read('apps/web/playwright.config.ts'), /^assertLocalEnv\(loadEnv\('production', import\.meta\.dirname, 'VITE_'\)\);/m);
  const maestro = read('scripts/ci/run-maestro.sh');
  assert.ok(maestro.indexOf('\nnode e2e/support/local-only.ts\n') > 0 && maestro.indexOf('\nnode e2e/support/local-only.ts\n') < maestro.indexOf('MODE="${1'), 'run-maestro.sh');
  const pipeline = read('ops/test/run-local-pipeline.sh');
  const at = pipeline.indexOf('e2e/support/local-only.ts" "$local_db" "$source_url"');
  assert.ok(at > 0 && at < pipeline.indexOf('\npsql '), 'run-local-pipeline.sh');
});

// A new seeder that opens a connection of its own goes around the guard. TypeScript and JavaScript: only the two guarded connectors, and the
// integration test files (covered by the vitest setup above). Shell: only the scripts listed here, each behind one of the checks above.
const OPENS = /new pg\.(Client|Pool)\b|from ['"](pg|postgres)['"]|(spawn|spawnSync|execFile|execFileSync|exec|execSync)\(\s*['"`](psql|pg_dump|pg_restore)\b/;
const CONNECTORS = ['e2e/support/seed.ts', 'backend/supabase/functions/tests/helpers/flow.ts'];
const SHELL = [
  'scripts/ci/run-maestro.sh', // the check is at its top
  'scripts/ci/s5a7-checks.sh', 'scripts/ci/s5a8-checks.sh', 'scripts/ci/s5a9-checks.sh', 'scripts/ci/assert-story114.sh', // run by run-maestro.sh
  'ops/test/run-local-pipeline.sh', // checks its two URLs
  'scripts/ci/test-local.sh', // psql inside this worktree's own database container
];
test('no seeder or harness script opens a database connection around the guard', () => {
  const code = harness.filter((f) => /\.(ts|tsx|mjs|js)$/.test(f) && !/\.int\.test\.ts$/.test(f) && !/(^ops\/test\/|\.test\.mjs$)/.test(f));
  const around = code.filter((f) => !CONNECTORS.includes(f) && OPENS.test(read(f)));
  assert.deepEqual(around, [], 'use psqlDb (e2e/support/seed.ts) or openDb (functions/tests/helpers/flow.ts)');
  // the pattern sees the ways a seeder would open one
  for (const way of ['new pg.Client({})', 'new pg.Pool()', "import pg from 'pg';", "spawnSync('psql', [url])", 'execSync(`psql ${url} -c x`)']) assert.match(way, OPENS);
  // a psql command line, not the word in a message or a comment, and not the drivers' $PSQL, which the scripts above set
  const commandLine = /(^|[;&|(]\s*|\btimeout \d+ )psql\s+["'$-]|PSQL="/m;
  const shell = harness.filter((f) => f.endsWith('.sh') && commandLine.test(read(f).replace(/^\s*#.*$/gm, '')));
  assert.deepEqual(shell.filter((f) => !SHELL.includes(f)), [], 'a new script with psql: put the check in front of it and list it here');
});

test('the shared connectors and the HTTP helpers call the guard', { skip: !PROTECTED_CONNECTORS_GUARDED && 'amend-local-db-guard.mjs is not applied yet' }, () => {
  assert.match(read('e2e/support/seed.ts'), /export function psqlDb\(url: string\): Db \{\n {2}assertLocalDatabase\(url\);/);
  assert.match(read('backend/supabase/functions/tests/helpers/flow.ts'), /assertLocalDatabase\(DB_URL\);\n {2}const client = new pg\.Client/);
  const flow = read('e2e/support/flow.ts');
  assert.equal(flow.match(/assertLocalHttp\(SUPABASE_URL\);/g)?.length, 2, 'fn and signIn');
  assert.match(read('e2e/support/seed-review-data.ts'), /assertLocalHttp\(c\.url, 'the upload address'\);\n {2}const put = await fetch/);
});

test('resetSql checks the accounts before it removes anything, and the export world checks its upload address', { skip: !RESET_CHECKS_ACCOUNTS && 'amend-release-safety-sr.mjs is not applied yet' }, () => {
  const seed = read('e2e/support/seed.ts');
  const reset = seed.slice(seed.indexOf('export const resetSql'));
  const check = reset.indexOf('reset refused:');
  assert.ok(check > 0 && check < reset.indexOf('truncate '), 'the account check comes before the first truncate');
  assert.match(read('e2e/web/support/export-world.ts'), /assertLocalHttp\(c\.url, 'the upload address'\);\n {2}const put = await fetch/);
});
