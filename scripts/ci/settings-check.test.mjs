// The owner's check of the GitHub settings (settings-check.yml). Run: node --test scripts/ci/settings-check.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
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
  B2_REGION: 'eu-central-003', B2_BACKUP_BUCKET: 'db-backups', BACKUP_AGE_RECIPIENTS: 'age1sample', VITE_STORAGE_ORIGINS: 'https://sampleaccount.r2.cloudflarestorage.com https://s3.eu-central-003.backblazeb2.com',
};
const secretsOf = (place) => Object.fromEntries(Object.entries(SECRETS).filter(([, p]) => p === place).map(([n]) => [n, 'sample-value']));
const bad = (all) => all.filter((r) => r.bad).map((r) => `${r.name}: ${r.state}`);

test('every setting in its place and form is good, in all three places', () => {
  assert.deepEqual(bad(rows('repository', words('repository', GOOD, secretsOf('repository')))), []);
  for (const place of ['ops', 'production']) assert.deepEqual(bad(rows(place, words(place, GOOD, { ...secretsOf('repository'), ...secretsOf(place) }))), []);
});
test('nothing set: every variable and secret is missing, each in one place only', () => {
  assert.deepEqual(bad(rows('repository', words('repository', {}))), [...Object.keys(VARIABLES), 'PRIVACY_CONTACT_NAME', 'PRIVACY_CONTACT_EMAIL'].map((n) => `${n}: missing`));
  for (const place of ['ops', 'production']) assert.deepEqual(bad(rows(place, words(place, {}))), Object.keys(secretsOf(place)).map((n) => `${n}: missing`));
});
test('a wrong form is named', () => {
  const wrong = {
    SUPABASE_URL: ['https://sampleref.supabase.co/', 'sampleref.supabase.co'], SUPABASE_PUBLISHABLE_KEY: ['sb_secret_sample', 'sb_publishable_a b'], SUPABASE_PROJECT_REF: ['other'],
    WEB_ORIGIN: ['https://fhr-web.pages.dev/', 'fhr-web.pages.dev', 'http://fhr-web.pages.dev'], GOOGLE_WEB_CLIENT_ID: ['1-sample', 'https://1-sample.apps.googleusercontent.com'], PAGES_PROJECT_NAME: ['fhr-web.pages.dev'],
    CLOUDFLARE_ACCOUNT_ID: ['https://sampleaccount.r2.cloudflarestorage.com', 'a b'], B2_S3_ENDPOINT: ['s3.eu-central-003.backblazeb2.com', 'https://s3.us-west-004.backblazeb2.com', 'https://s3.eu-central-003.backblazeb2.com/'],
    B2_REGION: ['us-west-004'], B2_BACKUP_BUCKET: ['fhr-documents'], BACKUP_AGE_RECIPIENTS: ['AGE-SECRET-KEY-1SAMPLE', 'age1sample AGE-SECRET-KEY-1SAMPLE'],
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
  assert.deepEqual(bad(rows('ops', words('ops', GOOD, secretsOf('ops')), ['B2_REGION'])), ['B2_REGION: wrong place']);
  assert.deepEqual(bad(rows('ops', words('ops', { ...GOOD, B2_REGION: '' }, secretsOf('ops')), ['B2_REGION'])), []);
});
test('a setting that must stay unset is named', () => {
  for (const [name, kind] of Object.entries(UNSET)) {
    const extra = { [name]: 'x' };
    assert.deepEqual(bad(rows('repository', words('repository', kind === 'variable' ? { ...GOOD, ...extra } : GOOD, kind === 'secret' ? { ...secretsOf('repository'), ...extra } : secretsOf('repository')))), [`${name}: must not be set`]);
  }
});
test('a name that the workflow did not check is never called good', () => {
  assert.ok(rows('ops', {}).every((r) => r.bad && r.state === 'not checked'));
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
test('no value can reach the log: every setting stands inside an expression whose only answers are the three words', () => {
  let seen = 0;
  for (const line of WORKFLOW.split('\n').filter((l) => /\b(vars|secrets)\b/.test(l) && !/^ {6,8}(- )?name: [\w ,]+$/.test(l) && !l.trim().startsWith('#'))) {
    const m = /^ {10}CHECK_([A-Z0-9_]+): \$\{\{ (.+) \}\}$/.exec(line);
    assert.ok(m, line);
    seen += 1;
    if (/\bsecrets\b/.test(line)) assert.equal(m[2], `secrets.${m[1]} != '' && 'set' || 'missing'`);
    else {
      assert.ok(m[2] === `vars.${m[1]} != '' && 'set' || 'missing'` || (m[2].startsWith(`vars.${m[1]} == '' && 'missing' || `) && m[2].endsWith(` && 'set' || 'format'`)), line);
      // between the first and the last word only true-or-false parts, joined by &&
      if (m[2].endsWith("'format'")) for (const part of m[2].split(" && 'missing' || ")[1].split(" && 'set' || ")[0].split(' && ')) assert.match(part, /^(!?(startsWith|endsWith|contains)\(.+\)|vars\.\w+ == ('[^']+'|format\(.+\)|vars\.\w+))$/);
    }
  }
  assert.ok(seen > 50);
  for (const name of SIGNING) assert.ok(!WORKFLOW.includes(name), name);
  assert.doesNotMatch(WORKFLOW, /toJSON|set -x|upload-artifact|pull_request|schedule/);
  assert.match(WORKFLOW, /^on:\n {2}workflow_dispatch:\n\npermissions: \{\}$/m);
  for (const name of ['repository', 'ops', 'production']) assert.match(job(name), /^ {4}if: .*github\.ref == 'refs\/heads\/main'/m);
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
  const run = (env) => spawnSync(process.execPath, [new URL('settings-check.mjs', import.meta.url).pathname, 'ops'], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  const ok = run(words('ops', GOOD, secretsOf('ops')));
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /\| JOB_SECRET \| secret \| ✅ set \|/);
  const no = run(words('ops', GOOD, { ...secretsOf('ops'), JOB_SECRET: '' }));
  assert.equal(no.status, 1);
  assert.match(no.stderr, /::error title=Settings still to do \(ops\)::JOB_SECRET: missing/);
  assert.equal(table('T', []).split('\n')[0], '### T');
});
