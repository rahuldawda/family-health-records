// STORY-085 / STORY-086 / OD-019, security review M5 and H1, team lead addendum 19 Dec 2026: the stand-in provider, its trust shim and the
// test-only switches exist in CI only, and the Supabase configuration that makes sign-up invite-only is present and closed everywhere else.
// Reads files only. Facts from the backend spike on GoTrue v2.199.0 / CLI 3.7.0: enable_signup = false blocks before the hook (so it must be true,
// with the hook as the gate); the hook runs only on user creation; the Google issuer is hard-coded (CI runs the stand-in as https://accounts.google.com
// behind a per-run CA and DNS shim, owned by backend-engineer under backend/supabase/scripts/ci-only/).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = resolve(import.meta.dirname, '../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const tracked = spawnSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).stdout.split('\n').filter(Boolean).filter((f) => existsSync(join(root, f)));
const workflows = readdirSync(join(root, '.github/workflows')).filter((f) => f.endsWith('.yml')).map((f) => ({ name: f, text: read(`.github/workflows/${f}`) }));
const ciText = workflows.find((w) => w.name === 'ci.yml')!.text;
const config = read('backend/supabase/config.toml');

/** Text of one TOML table, from its header line to the next header. */
function table(name: string): string | null {
  const m = config.match(new RegExp(`^\\[${name.replace(/\./g, '\\.')}\\][^\\n]*\\n([\\s\\S]*?)(?=^\\[|(?![\\s\\S]))`, 'm'));
  return m ? m[1]! : null;
}
const tablesUnder = (prefix: string) => [...config.matchAll(new RegExp(`^\\[(${prefix.replace(/\./g, '\\.')}\\.[A-Za-z0-9_]+)\\]`, 'gm'))].map((m) => m[1]!);
const setting = (t: string | null, key: string) => t?.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*(#.*)?$`, 'm'))?.[1] ?? null;
const unquote = (v: string | null) => (v === null ? null : v.replace(/^"(.*)"$/, '$1'));

// ---------------------------------------------------------------- where the stand-in may appear
const STANDIN = /FHR_TEST_OIDC|stand-?in|E2E_STANDIN|__FHR_E2E_GOOGLE__|fhr-e2e:|10\.0\.2\.2:54990/i;
// The release check's own name contains "standin"; it must be allowed to appear in the workflows that run it, and nowhere else is widened:
// the exact literal (and its script path) is removed from the text before the marker regex is applied.
const CHECK_LITERAL = /(?:scripts\/ci\/)?check-no-standin-in-artefacts(?:\.ts)?/g;
export const mentionsStandin = (text: string) => STANDIN.test(text.replace(CHECK_LITERAL, ''));
const SHIM = /trust-standin|tls-proxy|ci-only\/|\/etc\/hosts/;
const isTestOrDoc = (f: string) => /(^|\/)(test|tests|e2e)\//.test(f) || /\.(test|spec)\.[a-z]+$/.test(f) || /^docs\//.test(f) || /\.md$/.test(f) || /^scripts\/ci\//.test(f) || /^\.claude\//.test(f);
const STANDIN_ALLOWED = (f: string) =>
  isTestOrDoc(f) || f === '.github/workflows/ci.yml' || /^backend\/supabase\/scripts\/ci-only\//.test(f) ||
  /^apps\/(web|mobile)\/(src|app)\//.test(f) || /^apps\/(web\/vite\.config\.ts|mobile\/app\.config\.ts)$/.test(f) || // the app files that read the E2E flag
  f === 'backend/supabase/functions/prepare-invite/index.ts' || f === 'backend/supabase/functions/_shared/oidc-override.ts' || // read FHR_TEST_OIDC_JWKS_URL
  f === 'ops/backup.sh'; // the word "stand-in" in a comment about the S3 test double, nothing else (checked below)
const SHIM_ALLOWED = (f: string) => isTestOrDoc(f) || f === '.github/workflows/ci.yml' || /^backend\/supabase\/scripts\/ci-only\//.test(f);

describe('STORY-085 the stand-in provider and its trust shim are CI-only (OD-019, M5)', () => {
  it('STORY-085 M5 no tracked file outside CI, tests, docs and the app files that read the E2E flag mentions the stand-in or its switches', () => {
    const offenders = tracked.filter((f) => !STANDIN_ALLOWED(f) && mentionsStandin(read(f)));
    expect(offenders).toEqual([]);
  });

  it('STORY-085 M5 self-test: a workflow whose only mention is the release check passes the scan, any other standin mention in it still fails', () => {
    const only = 'steps:\n  - run: node scripts/ci/check-no-standin-in-artefacts.ts dist\n  - run: node check-no-standin-in-artefacts.ts apps/web/dist\n';
    expect(mentionsStandin(only)).toBe(false);
    expect(mentionsStandin(only + '  - run: node e2e/support/standin-oidc.ts\n')).toBe(true);
    expect(mentionsStandin(only + '  env: { STANDIN_URL: x }\n')).toBe(true);
    expect(mentionsStandin(only + '  - run: echo trust-standin\n')).toBe(true);
    expect(mentionsStandin('check-no-standin-in-artefacts-extra standin')).toBe(true);
    expect(mentionsStandin('FHR_TEST_OIDC_JWKS_URL: x')).toBe(true);
    expect(mentionsStandin('nothing here')).toBe(false);
  });

  it('STORY-085 M5 ops/backup.sh mentions "stand-in" only for the S3 test double, never a sign-in switch', () => {
    expect(read('ops/backup.sh')).not.toMatch(/FHR_TEST_OIDC|E2E_STANDIN|__FHR_E2E_GOOGLE__|fhr-e2e:|10\.0\.2\.2:54990/);
  });

  it('STORY-085 addendum 1 the trust-shim markers (trust-standin, tls-proxy, ci-only/, /etc/hosts) appear only in ci.yml, backend/supabase/scripts/ci-only/**, tests and docs', () => {
    const offenders = tracked.filter((f) => !SHIM_ALLOWED(f) && SHIM.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it('STORY-085 addendum 1 ci.yml starts the stand-in as the Google issuer and gives the functions only the JWKS override', () => {
    expect(ciText).toContain('e2e/support/standin-oidc.ts');
    expect(ciText).toContain('STANDIN_ISSUER');
    expect(ciText).toContain('FHR_TEST_OIDC_JWKS_URL');
    expect(ciText, 'the functions\' issuer is always Google\'s: no issuer override exists').not.toContain('FHR_TEST_OIDC_ISSUER');
  });

  it('STORY-067 AC13 ci.yml writes the functions server output to a file named by FUNCTIONS_LOG_FILE so the no-token-in-logs test can read it', () => {
    expect(ciText).toContain('FUNCTIONS_LOG_FILE');
  });

  it('STORY-085 ci.yml gives the integration tests the stand-in address and the publishable key', () => {
    expect(ciText).toContain('STANDIN_URL');
    expect(ciText).toContain('SUPABASE_PUBLISHABLE_KEY');
  });

  it('STORY-085 addendum 1 every ci.yml job that touches the stand-in or the shim has no environment, no secrets reference and no permission beyond contents: read', () => {
    const jobs = (parse(ciText) as { jobs: Record<string, Record<string, unknown>> }).jobs;
    const touching = Object.entries(jobs).filter(([, j]) => STANDIN.test(JSON.stringify(j)) || SHIM.test(JSON.stringify(j)));
    expect(touching.length, 'at least the functions job uses the stand-in').toBeGreaterThan(0);
    for (const [name, job] of touching) {
      expect(job.environment, `${name}: environment`).toBeUndefined();
      expect(JSON.stringify(job), `${name}: secrets`).not.toMatch(/secrets\./);
      expect(job.permissions, `${name}: permissions`).toEqual({ contents: 'read' });
    }
  });

  it('STORY-085 addendum 1 no job uploads the PKI folder or any key, certificate or CA file as an artefact', () => {
    const jobs = (parse(ciText) as { jobs: Record<string, { steps?: Array<{ uses?: string; with?: { path?: string } }> }> }).jobs;
    for (const [name, job] of Object.entries(jobs)) {
      for (const step of job.steps ?? []) {
        if (step.uses?.includes('upload-artifact')) expect(String(step.with?.path ?? ''), `${name} uploads`).not.toMatch(/pki|\.pem|\.key|\.crt|certs?\b|ca[-_/]/i);
      }
    }
  });

  it('STORY-085 addendum 1 ci-only/: guard.sh checks CI and GITHUB_ACTIONS and exits 78, every other .sh sources it first, every non-.sh file is used only from a ci-only .sh', () => {
    const dir = join(root, 'backend/supabase/scripts/ci-only');
    expect(existsSync(dir), 'backend/supabase/scripts/ci-only/ is needed for the DNS and TLS shim').toBe(true);
    const files = readdirSync(dir).filter((f) => !f.startsWith('.'));
    expect(files).toContain('guard.sh');
    const guard = readFileSync(join(dir, 'guard.sh'), 'utf8');
    expect(guard).toMatch(/\bCI\b/);
    expect(guard).toMatch(/GITHUB_ACTIONS/);
    expect(guard).toMatch(/exit\s+78\b/);
    const shells = files.filter((f) => f.endsWith('.sh') && f !== 'guard.sh');
    for (const f of shells) {
      const lines = readFileSync(join(dir, f), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
      // the first command must source guard.sh; only `set` lines and the assignment that locates this directory may come before it
      const firstCommand = lines.find((l) => !/^set\s+[-+]/.test(l) && !/^[A-Za-z_]+=\$\(cd "\$\(dirname "\$\{BASH_SOURCE\[0\]\}"\)" && pwd\)$/.test(l)) ?? '';
      expect(firstCommand, `${f}: the first command must source guard.sh`).toMatch(/^(\.|source)\s+.*guard\.sh/);
    }
    const others = files.filter((f) => !f.endsWith('.sh'));
    const shellText = shells.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
    for (const f of others) {
      expect(shellText, `${f} must be started by a ci-only .sh script, because it can run inside a container with no CI variables`).toContain(f);
      for (const other of tracked.filter((t) => !t.startsWith('backend/supabase/scripts/ci-only/') && !isTestOrDoc(t) && t !== '.github/workflows/ci.yml')) {
        expect(read(other), `${other} must not reference ci-only/${f}`).not.toContain(f);
      }
    }
  });

  it('STORY-085 addendum 1 neither bootstrap-owner.ts nor deploy-backend.yml references ci-only/', () => {
    expect(read('.github/workflows/deploy-backend.yml')).not.toContain('ci-only/');
    const b = 'backend/supabase/scripts/bootstrap-owner.ts';
    if (existsSync(join(root, b))) expect(read(b)).not.toContain('ci-only/');
  });

  it('STORY-085 addendum 1 no migration mentions spike_ (spike tables never ship)', () => {
    for (const f of tracked.filter((x) => /^backend\/supabase\/migrations\//.test(x))) expect(read(f), f).not.toMatch(/spike_/i);
  });

  it('STORY-085 M5 no workflow runs supabase config push (config.toml is never pushed from CI)', () => {
    for (const w of workflows) expect(w.text, w.name).not.toMatch(/supabase\s+config\s+push/);
  });
});

describe('STORY-085 M5 the release build-artefact check', () => {
  const script = join(root, 'scripts/ci/check-no-standin-in-artefacts.ts');

  it('STORY-085 M5 scripts/ci/check-no-standin-in-artefacts.ts exists and fails on a build folder holding any stand-in switch', () => {
    expect(existsSync(script), 'devops-release writes scripts/ci/check-no-standin-in-artefacts.ts <folder>...').toBe(true);
    for (const marker of ['__FHR_E2E_GOOGLE__', 'VITE_E2E_STANDIN', 'EXPO_PUBLIC_E2E_STANDIN', 'fhr-e2e://identity', 'http://10.0.2.2:54990']) {
      const d = mkdtempSync(join(tmpdir(), 'artefact-'));
      writeFileSync(join(d, 'bundle.js'), `var a = 1; console.log("${marker}");`);
      const r = spawnSync('node', [script, d], { encoding: 'utf8' });
      expect(r.status, marker).toBe(1);
      expect(r.stdout + r.stderr, 'names the file, never prints its content').toContain('bundle.js');
      expect(r.stdout + r.stderr).not.toContain('console.log');
    }
  });

  it('STORY-085 M5 the check passes on a clean build folder and exits 2 when no folder is given', () => {
    const d = mkdtempSync(join(tmpdir(), 'artefact-'));
    writeFileSync(join(d, 'bundle.js'), 'var a = 1; console.log("hello");');
    expect(spawnSync('node', [script, d], { encoding: 'utf8' }).status).toBe(0);
    expect(spawnSync('node', [script], { encoding: 'utf8' }).status).toBe(2);
  });

  it('STORY-085 M5 every workflow that deploys or releases runs the check', () => {
    const publishing = workflows.filter((w) => /deploy|release/i.test(w.name));
    expect(publishing.length).toBeGreaterThan(0);
    for (const w of publishing) expect(w.text, w.name).toContain('check-no-standin-in-artefacts');
  });
});

describe('STORY-085 / STORY-086 H1 Supabase configuration: invite-only Google sign-in and nothing else', () => {
  it('STORY-085 H1 Google is the only provider that is on, with its client id and secret read from the environment', () => {
    const g = table('auth.external.google');
    expect(g, 'config.toml needs [auth.external.google]').not.toBeNull();
    expect(setting(g, 'enabled')).toBe('true');
    expect(unquote(setting(g, 'client_id'))).toBe('env(GOOGLE_WEB_CLIENT_ID)');
    expect(unquote(setting(g, 'secret'))).toBe('env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)');
    expect(setting(g, 'skip_nonce_check')).toBe('false');
    expect(setting(g, 'email_optional')).toBe('false');
    const url = unquote(setting(g, 'url'));
    expect(url === null || url === '' || /^env\(/.test(url), 'the Google issuer URL is never overridden in config.toml').toBe(true);
  });

  it('STORY-085 H1 every other external provider is disabled', () => {
    const others = tablesUnder('auth.external').filter((t) => t !== 'auth.external.google');
    expect(others.length).toBeGreaterThan(0);
    for (const t of others) expect(setting(table(t), 'enabled'), t).toBe('false');
  });

  it('STORY-085 H1 email, phone, web3, third-party, anonymous, passkey and manual linking are all off', () => {
    expect(setting(table('auth.email'), 'enabled'), '[auth.email] enabled').toBe('false');
    expect(setting(table('auth.sms'), 'enabled'), '[auth.sms] enabled').toBe('false');
    for (const t of [...tablesUnder('auth.web3'), ...tablesUnder('auth.third_party')]) expect(setting(table(t), 'enabled'), t).toBe('false');
    expect(setting(table('auth'), 'enable_anonymous_sign_ins')).toBe('false');
    expect(setting(table('auth'), 'enable_manual_linking')).toBe('false');
    const passkey = table('auth.passkey');
    if (passkey !== null) expect(setting(passkey, 'enabled')).toBe('false');
  });

  it('STORY-086 the Before User Created hook is enabled and points at exactly pg-functions://postgres/public/hook_before_user_created', () => {
    const hook = table('auth.hook.before_user_created');
    expect(hook, 'config.toml needs an [auth.hook.before_user_created] table').not.toBeNull();
    expect(setting(hook, 'enabled')).toBe('true');
    expect(unquote(setting(hook, 'uri'))).toBe('pg-functions://postgres/public/hook_before_user_created');
  });

  it('STORY-086 sign-up is enabled (false blocks before the hook, 422 signup_disabled) and only together with the hook, which is then the gate', () => {
    const signup = setting(table('auth'), 'enable_signup');
    const hookOn = setting(table('auth.hook.before_user_created'), 'enabled') === 'true';
    if (signup === 'true') expect(hookOn, 'enable_signup = true without the invite hook would open sign-up to everyone').toBe(true);
    expect(signup).toBe('true');
  });

  it.each(['invite-preview', 'prepare-invite', 'redeem-invite'])('STORY-067 %s is a configured function that authenticates itself (verify_jwt = false)', (name) => {
    const t = table(`functions.${name}`);
    expect(t, `config.toml needs [functions.${name}]`).not.toBeNull();
    expect(setting(t, 'enabled')).toBe('true');
    expect(setting(t, 'verify_jwt')).toBe('false');
  });
});
