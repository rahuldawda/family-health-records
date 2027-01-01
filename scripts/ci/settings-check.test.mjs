// The owner's check of the GitHub settings (settings-check.yml). Run: node --test scripts/ci/settings-check.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { LATER, SECRETS, SIGNING, UNSET, VARIABLES, protection, rows, table } from './settings-check.mjs';

const DIR = new URL('../../.github/workflows/', import.meta.url);
const WORKFLOW = readFileSync(new URL('settings-check.yml', DIR), 'utf8');
const job = (name) => WORKFLOW.slice(WORKFLOW.indexOf(`\n  ${name}:\n`)).split(/\n(?= {2}[a-z]+:\n)/).filter(Boolean)[0];
const checks = (name) => Object.fromEntries([...job(name).matchAll(/^ {10}CHECK_([A-Z0-9_]+): \$\{\{ (.+) \}\}$/gm)].map((m) => [m[1], m[2]]));
// The workflow's own expressions, worked out here: && and || bind and answer as in JavaScript; an unset setting is an empty text.
const unset = (values) => new Proxy(values, { get: (o, k) => o[k] ?? '' });
const low = (s) => s.toLowerCase();
const fns = { startsWith: (a, b) => low(a).startsWith(low(b)), endsWith: (a, b) => low(a).endsWith(low(b)), contains: (a, b) => low(a).includes(low(b)), format: (t, ...a) => t.replace(/\{(\d)\}/g, (_, i) => a[i]) };
const work = (expression, vars, secrets = {}) => new Function('vars', 'secrets', ...Object.keys(fns), `return ${expression};`)(unset(vars), unset(secrets), ...Object.values(fns));
const words = (name, vars, secrets) => Object.fromEntries(Object.entries(checks(name)).map(([k, e]) => [`CHECK_${k}`, work(e, vars, secrets)]));

const GOOD = {
  SUPABASE_URL: 'https://sampleref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_sample', SUPABASE_PROJECT_REF: 'sampleref', WEB_ORIGIN: 'https://fhr-web.pages.dev',
  GOOGLE_WEB_CLIENT_ID: '1-sample.apps.googleusercontent.com', PAGES_PROJECT_NAME: 'fhr-web', CLOUDFLARE_ACCOUNT_ID: 'sampleaccount', B2_S3_ENDPOINT: 'https://s3.eu-central-003.backblazeb2.com',
  B2_REGION: 'eu-central-003', B2_BACKUP_BUCKET: 'fhr-db-backups-abc123', B2_DOCS_BUCKET: 'fhr-documents-overflow-abc123', BACKUP_AGE_RECIPIENTS: 'age1sample', VITE_STORAGE_ORIGINS: 'https://sampleaccount.r2.cloudflarestorage.com https://s3.eu-central-003.backblazeb2.com',
};
const secretsOf = (place) => Object.fromEntries(Object.entries(SECRETS).filter(([, p]) => p === place).map(([n]) => [n, 'sample-value']));
const EVERY = [...Object.keys(VARIABLES), ...Object.keys(SECRETS), ...LATER, ...Object.keys(UNSET)];
const NONE = [...LATER, ...Object.keys(UNSET)];
const bad = (all) => all.filter((r) => r.bad).map((r) => `${r.name}: ${r.state}`);

test('every setting in its place and form is good, in all three places', () => {
  assert.deepEqual(bad(rows('repository', words('repository', GOOD, secretsOf('repository')))), []);
  for (const place of ['ops', 'production']) assert.deepEqual(bad(rows(place, words(place, GOOD, { ...secretsOf('repository'), ...secretsOf(place) }), NONE)), []);
});
test('nothing set: every variable and secret is missing, each in one place only', () => {
  assert.deepEqual(bad(rows('repository', words('repository', {}))), [...Object.keys(VARIABLES), 'PRIVACY_CONTACT_NAME', 'PRIVACY_CONTACT_EMAIL'].map((n) => `${n}: missing`));
  for (const place of ['ops', 'production']) assert.deepEqual(bad(rows(place, words(place, {}), EVERY)), Object.keys(secretsOf(place)).map((n) => `${n}: missing`));
});
test('a wrong form is named', () => {
  const wrong = {
    SUPABASE_URL: ['https://sampleref.supabase.co/', 'sampleref.supabase.co'], SUPABASE_PUBLISHABLE_KEY: ['sb_secret_sample', 'sb_publishable_a b'], SUPABASE_PROJECT_REF: ['other'],
    WEB_ORIGIN: ['https://fhr-web.pages.dev/', 'fhr-web.pages.dev', 'http://fhr-web.pages.dev'], GOOGLE_WEB_CLIENT_ID: ['1-sample', 'https://1-sample.apps.googleusercontent.com'], PAGES_PROJECT_NAME: ['fhr-web.pages.dev'],
    CLOUDFLARE_ACCOUNT_ID: ['https://sampleaccount.r2.cloudflarestorage.com', 'a b'], B2_S3_ENDPOINT: ['s3.eu-central-003.backblazeb2.com', 'https://s3.us-west-004.backblazeb2.com', 'https://s3.eu-central-003.backblazeb2.com/'],
    B2_REGION: ['us-west-004'], B2_BACKUP_BUCKET: ['db-backups', 'fhr-documents-eu'], B2_DOCS_BUCKET: ['fhr-db-backups-abc123'], BACKUP_AGE_RECIPIENTS: ['AGE-SECRET-KEY-1SAMPLE', 'age1sample AGE-SECRET-KEY-1SAMPLE'],
    VITE_STORAGE_ORIGINS: ['https://sampleaccount.r2.cloudflarestorage.com', 'https://s3.eu-central-003.backblazeb2.com', `${GOOD.VITE_STORAGE_ORIGINS}/`],
  };
  assert.deepEqual(Object.keys(wrong), Object.keys(VARIABLES));
  for (const [name, values] of Object.entries(wrong)) for (const value of values) {
    const found = bad(rows('repository', words('repository', { ...GOOD, [name]: value }, secretsOf('repository'))));
    assert.ok(found.includes(`${name}: wrong format`), `${name} = ${value}: ${found}`);
  }
});
test('a setting in the wrong place is named, with where it goes', () => {
  const open = rows('repository', words('repository', GOOD, { ...secretsOf('repository'), SUPABASE_DB_PASSWORD: 'x' }));
  assert.deepEqual(bad(open), ['SUPABASE_DB_PASSWORD: wrong place']);
  assert.match(open.find((r) => r.bad).hint, /environment production/);
});
test('a setting inside an environment that belongs elsewhere, or replaces a good one, is named', () => {
  const name = Object.fromEntries([['PRIVACY_CONTACT_NAME', 'x']]);
  const ops = (vars, secrets, missing) => bad(rows('ops', words('ops', vars, { ...secretsOf('ops'), ...secrets }), missing));
  assert.deepEqual(ops(GOOD, {}, ['B2_REGION']), ['B2_REGION: wrong place']);
  assert.deepEqual(ops({ ...GOOD, B2_REGION: '' }, {}, ['B2_REGION']), []);
  assert.deepEqual(ops(GOOD, { SUPABASE_DB_PASSWORD: 'x', ...name }, ['SUPABASE_DB_PASSWORD', 'PRIVACY_CONTACT_NAME']), ['PRIVACY_CONTACT_NAME', 'SUPABASE_DB_PASSWORD'].map((n) => `${n}: wrong place`));
  assert.deepEqual(ops(GOOD, { R2_USAGE_ACCESS_KEY_ID: 'x' }, ['R2_USAGE_ACCESS_KEY_ID']), ['R2_USAGE_ACCESS_KEY_ID: must not be set']);
  assert.deepEqual(ops({ ...GOOD, BACKUP_AGE_RECIPIENTS: 'AGE-SECRET-KEY-1SAMPLE' }, {}, []), ['BACKUP_AGE_RECIPIENTS: wrong place']);
  // named once, by the first job, when it is a repository variable in a wrong form
  assert.deepEqual(ops({ ...GOOD, WEB_ORIGIN: 'x' }, {}, ['WEB_ORIGIN:format']), []);
  const hint = rows('ops', words('ops', { ...GOOD, BACKUP_AGE_RECIPIENTS: 'AGE-SECRET-KEY-1SAMPLE' }, secretsOf('ops')), ['BACKUP_AGE_RECIPIENTS']).find((r) => r.bad).hint;
  assert.match(hint, /Delete it here; .*make a new one/);
  // named once, by the first job, when it is a repository secret
  assert.deepEqual(ops(GOOD, { SUPABASE_DB_PASSWORD: 'x' }, []), []);
  assert.deepEqual(ops(GOOD, {}, undefined), ['the answer of the first job: not known']);
});
test('a setting that must stay unset is named', () => {
  for (const [name, kind] of Object.entries(UNSET)) {
    const extra = { [name]: 'x' };
    assert.deepEqual(bad(rows('repository', words('repository', kind === 'variable' ? { ...GOOD, ...extra } : GOOD, kind === 'secret' ? { ...secretsOf('repository'), ...extra } : secretsOf('repository')))), [`${name}: must not be set`]);
  }
});
test('a name that the workflow did not check is never called good', () => {
  assert.ok(rows('ops', {}, []).every((r) => r.bad && r.state === 'not checked'));
  assert.ok(rows('repository', {}).filter((r) => !LATER.includes(r.name)).every((r) => r.bad));
});
test('every owner setting that a workflow reads is in the lists, and each secret in the environment of the job that reads it', () => {
  const known = { vars: [...Object.keys(VARIABLES), ...LATER, ...Object.keys(UNSET)], secrets: [...Object.keys(SECRETS), ...SIGNING, ...Object.keys(UNSET)] };
  const used = new Set();
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.yml') && f !== 'settings-check.yml')) {
    const text = readFileSync(new URL(file, DIR), 'utf8');
    const places = new Set([...text.matchAll(/^ {4}environment: (\w+)$/gm)].map((m) => m[1]));
    for (const [, kind, name] of text.matchAll(/\b(vars|secrets)\.([A-Z][A-Z0-9_]+)/g)) {
      used.add(name);
      assert.ok(known[kind].includes(name), `${file} reads ${kind}.${name}: add it to settings-check.mjs`);
      if (kind === 'secrets' && SECRETS[name] && SECRETS[name] !== 'repository') assert.deepEqual([...places], [SECRETS[name]], `${file} ${name}`);
    }
  }
  assert.deepEqual([...known.vars, ...known.secrets].filter((n) => !used.has(n)), []);
});
// What each form is, word for word. A change here needs the security review of the workflow.
const FORMS = {
  SUPABASE_URL: "startsWith(vars.SUPABASE_URL, 'https://') && endsWith(vars.SUPABASE_URL, '.supabase.co') && !contains(vars.SUPABASE_URL, ' ')",
  SUPABASE_PUBLISHABLE_KEY: "startsWith(vars.SUPABASE_PUBLISHABLE_KEY, 'sb_publishable_') && !contains(vars.SUPABASE_PUBLISHABLE_KEY, ' ')",
  SUPABASE_PROJECT_REF: "vars.SUPABASE_URL == format('https://{0}.supabase.co', vars.SUPABASE_PROJECT_REF) && !contains(vars.SUPABASE_PROJECT_REF, ' ')",
  WEB_ORIGIN: "vars.WEB_ORIGIN == 'https://fhr-web.pages.dev'",
  GOOGLE_WEB_CLIENT_ID: "endsWith(vars.GOOGLE_WEB_CLIENT_ID, '.apps.googleusercontent.com') && !contains(vars.GOOGLE_WEB_CLIENT_ID, '/') && !contains(vars.GOOGLE_WEB_CLIENT_ID, ' ')",
  PAGES_PROJECT_NAME: "vars.PAGES_PROJECT_NAME == 'fhr-web'",
  CLOUDFLARE_ACCOUNT_ID: "!contains(vars.CLOUDFLARE_ACCOUNT_ID, '/') && !contains(vars.CLOUDFLARE_ACCOUNT_ID, '.') && !contains(vars.CLOUDFLARE_ACCOUNT_ID, ' ')",
  B2_S3_ENDPOINT: "startsWith(vars.B2_S3_ENDPOINT, 'https://s3.eu-') && endsWith(vars.B2_S3_ENDPOINT, '.backblazeb2.com') && !contains(vars.B2_S3_ENDPOINT, ' ')",
  B2_REGION: "vars.B2_S3_ENDPOINT == format('https://s3.{0}.backblazeb2.com', vars.B2_REGION) && !contains(vars.B2_REGION, ' ')",
  B2_BACKUP_BUCKET: "startsWith(vars.B2_BACKUP_BUCKET, 'fhr-db-backups-')",
  B2_DOCS_BUCKET: "startsWith(vars.B2_DOCS_BUCKET, 'fhr-documents-overflow-')",
  BACKUP_AGE_RECIPIENTS: "startsWith(vars.BACKUP_AGE_RECIPIENTS, 'age1') && !contains(vars.BACKUP_AGE_RECIPIENTS, 'SECRET') && !contains(vars.BACKUP_AGE_RECIPIENTS, ' ')",
  VITE_STORAGE_ORIGINS: "contains(vars.VITE_STORAGE_ORIGINS, format('https://{0}.r2.cloudflarestorage.com', vars.CLOUDFLARE_ACCOUNT_ID)) && contains(vars.VITE_STORAGE_ORIGINS, vars.B2_S3_ENDPOINT) && !contains(vars.VITE_STORAGE_ORIGINS, '.com/')",
};
// The workflow without its comment lines and its checks, word for word: triggers, permissions, environments, pinned actions, and what runs.
const SKELETON = String.raw`name: settings-check

on:
  workflow_dispatch:

permissions: {}

concurrency:
  group: settings-check
  cancel-in-progress: true

jobs:
  repository:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      actions: read # the rules of the environments
    outputs:
      missing: << steps.check.outputs.missing >>
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
          sparse-checkout: |
            scripts/ci
            .nvmrc
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version-file: .nvmrc
      - id: check
        name: Repository variables, repository secrets, locks
        env:
          GITHUB_TOKEN: << github.token >>
<checks>
        run: node scripts/ci/settings-check.mjs repository

  ops:
    needs: repository
    if: << !cancelled() && github.ref == 'refs/heads/main' >>
    environment: ops
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
          sparse-checkout: |
            scripts/ci
            .nvmrc
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version-file: .nvmrc
      - name: Secrets of the environment ops
        env:
          REPOSITORY_MISSING: << needs.repository.outputs.missing >>
<checks>
        run: node scripts/ci/settings-check.mjs ops

  production:
    needs: repository
    if: << !cancelled() && github.ref == 'refs/heads/main' >>
    environment: production
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
          sparse-checkout: |
            scripts/ci
            .nvmrc
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version-file: .nvmrc
      - name: Secrets of the environment production
        env:
          REPOSITORY_MISSING: << needs.repository.outputs.missing >>
<checks>
        run: node scripts/ci/settings-check.mjs production
`.replaceAll('<<', '${{').replaceAll('>>', '}}');
test('no value can reach the log: the workflow is exactly what was reviewed, and each setting gives one of three words', () => {
  const plain = (name, kind) => `${kind}.${name} != '' && 'set' || 'missing'`;
  const expected = [
    ...Object.keys(VARIABLES).map((n) => [n, `vars.${n} == '' && 'missing' || ${FORMS[n]} && 'set' || 'format'`]),
    ...LATER.map((n) => [n, plain(n, 'vars')]), ...Object.entries(UNSET).filter(([, k]) => k === 'variable').map(([n]) => [n, plain(n, 'vars')]),
    ...Object.keys(SECRETS).map((n) => [n, plain(n, 'secrets')]), ...Object.entries(UNSET).filter(([, k]) => k === 'secret').map(([n]) => [n, plain(n, 'secrets')]),
  ].map(([n, e]) => `          CHECK_${n}: $\u007b{ ${e} }}\n`).join('');
  assert.equal(WORKFLOW.split('\n').filter((l) => !/^ *#/.test(l)).join('\n'), SKELETON.replaceAll('<checks>\n', () => expected));
  assert.ok(WORKFLOW.split('\n').filter((l) => /^ *#/.test(l)).every((l) => !l.includes('${{')), 'an expression in a comment line');
  // each part is true or false, so no part can itself be the answer
  for (const form of Object.values(FORMS)) for (const part of form.split(' && ')) assert.match(part, /^(!?(startsWith|endsWith|contains)\(.+\)|vars\.\w+ == ('[^']+'|format\(.+\)))$/);
  for (const name of SIGNING) assert.ok(!WORKFLOW.includes(name), name);
});
test('the locks: only main, your approval, no skipping', () => {
  const policy = { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
  const main = [{ name: 'main', type: 'branch' }];
  const reviewers = { protection_rules: [{ type: 'required_reviewers', reviewers: [{ type: 'User' }] }] };
  assert.deepEqual(bad(protection('production', { ...policy, ...reviewers, can_admins_bypass: false }, main)), []);
  assert.deepEqual(bad(protection('ops', policy, main)), []);
  assert.equal(bad(protection('production', { deployment_branch_policy: null, protection_rules: [], can_admins_bypass: true }, [])).length, 3);
  for (const policies of [[], [{ name: '*' }], [...main, { name: 'x' }], [{ name: 'main', type: 'tag' }]]) assert.equal(bad(protection('ops', policy, policies)).length, 1);
  assert.equal(protection('production', { ...policy, ...reviewers }, main).at(-1).state, 'not known');
});
test('the script ends red with the names, and prints the table', () => {
  const run = (env) => spawnSync(process.execPath, [new URL('settings-check.mjs', import.meta.url).pathname, 'ops'], { env: { PATH: process.env.PATH, REPOSITORY_MISSING: `names:${NONE.join(' ')}`, ...env }, encoding: 'utf8' });
  const ok = run(words('ops', GOOD, secretsOf('ops')));
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /\| JOB_SECRET \| secret \| ✅ set \|/);
  const no = run(words('ops', GOOD, { ...secretsOf('ops'), JOB_SECRET: '' }));
  assert.equal(no.status, 1);
  assert.match(no.stderr, /::error title=Settings still to do \(ops\)::JOB_SECRET: missing/);
  // what the first job passes on: names and the word format, nothing else
  const file = join(mkdtempSync(join(tmpdir(), 'settings-check-')), 'out');
  spawnSync(process.execPath, [new URL('settings-check.mjs', import.meta.url).pathname, 'repository'], { env: { PATH: process.env.PATH, GITHUB_OUTPUT: file, GITHUB_API_URL: 'http://127.0.0.1:1', ...words('repository', { ...GOOD, B2_REGION: '', WEB_ORIGIN: 'x' }, secretsOf('repository')) } });
  const passed = readFileSync(file, 'utf8');
  assert.match(passed, /^missing=names:[A-Z0-9_]+(:format)?( [A-Z0-9_]+(:format)?)*\n$/);
  assert.deepEqual(passed.trim().slice(14).split(' ').filter((n) => Object.hasOwn(VARIABLES, n.split(':')[0])), ['WEB_ORIGIN:format', 'B2_REGION']);
  assert.equal(table('T', []).split('\n')[0], '### T');
});
