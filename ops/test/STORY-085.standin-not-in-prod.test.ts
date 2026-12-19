// STORY-085 / STORY-086 / OD-019: the stand-in provider and the test-only trust settings exist in CI only, and the Supabase
// configuration the sign-in design needs is present. Reads files only. The config keys below follow the shape of the existing
// backend/supabase/config.toml; the names of the hook section and its uri scheme are UNVERIFIED (supabase.com not reachable
// on 19 Dec 2026, SLICE2_ACCEPTANCE.md section 9): if the CLI wants different spelling, tell qa-lead and this file is updated.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const wf = join(root, '.github/workflows');
const workflows = readdirSync(wf).filter((f) => f.endsWith('.yml')).map((f) => ({ name: f, text: readFileSync(join(wf, f), 'utf8') }));
const config = readFileSync(join(root, 'backend/supabase/config.toml'), 'utf8');

/** Text of one TOML table, from its header line to the next header. */
function table(name: string): string | null {
  const m = config.match(new RegExp(`^\\[${name.replace(/\./g, '\\.')}\\][^\\n]*\\n([\\s\\S]*?)(?=^\\[|(?![\\s\\S]))`, 'm'));
  return m ? m[1]! : null;
}
const setting = (t: string | null, key: string) => t?.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*(#.*)?$`, 'm'))?.[1] ?? null;

describe('STORY-085 the stand-in provider is CI-only (OD-019)', () => {
  it('STORY-085 no workflow except ci.yml mentions the stand-in, its trust variables or the test build flags', () => {
    for (const w of workflows.filter((x) => x.name !== 'ci.yml')) {
      expect(w.text, w.name).not.toMatch(/FHR_TEST_OIDC|standin|STANDIN|E2E_STANDIN/);
    }
  });

  it('STORY-085 ci.yml starts the stand-in and points the functions at its issuer and key set', () => {
    const ci = workflows.find((w) => w.name === 'ci.yml')!.text;
    expect(ci).toContain('e2e/support/standin-oidc.ts');
    expect(ci).toContain('FHR_TEST_OIDC_ISSUER');
    expect(ci).toContain('FHR_TEST_OIDC_JWKS_URL');
  });

  it('STORY-067 AC13 ci.yml writes the functions server output to a file named by FUNCTIONS_LOG_FILE so the no-token-in-logs test can read it', () => {
    expect(workflows.find((w) => w.name === 'ci.yml')!.text).toContain('FUNCTIONS_LOG_FILE');
  });

  it('STORY-085 ci.yml gives the integration tests the stand-in address and the publishable key', () => {
    const ci = workflows.find((w) => w.name === 'ci.yml')!.text;
    expect(ci).toContain('STANDIN_URL');
    expect(ci).toContain('SUPABASE_PUBLISHABLE_KEY');
  });
});

describe('STORY-085 / STORY-086 Supabase configuration for invite-only Google sign-in', () => {
  it('STORY-085 the Google provider is enabled and nothing else can sign a person in', () => {
    expect(setting(table('auth.external.google'), 'enabled')).toBe('true');
    expect(setting(table('auth'), 'enable_anonymous_sign_ins')).toBe('false');
    expect(setting(table('auth.external.apple'), 'enabled')).toBe('false');
  });

  it('STORY-086 the Before User Created hook is enabled and points at public.hook_before_user_created (sign-up is only open because this gate is on)', () => {
    const hook = table('auth.hook.before_user_created');
    expect(hook, 'config.toml needs an [auth.hook.before_user_created] table').not.toBeNull();
    expect(setting(hook, 'enabled')).toBe('true');
    expect(setting(hook, 'uri')).toContain('hook_before_user_created');
  });

  it('STORY-086 sign-up is enabled in Auth only together with the hook (the hook is then the gate), never alone', () => {
    const signup = setting(table('auth'), 'enable_signup');
    const hookOn = setting(table('auth.hook.before_user_created'), 'enabled') === 'true';
    if (signup === 'true') expect(hookOn, 'enable_signup = true without the invite hook would open sign-up to everyone').toBe(true);
    // The design needs new Google identities to reach the hook at all.
    expect(signup).toBe('true');
  });

  it.each(['invite-preview', 'prepare-invite', 'redeem-invite'])('STORY-067 %s is a configured function that authenticates itself (verify_jwt = false)', (name) => {
    const t = table(`functions.${name}`);
    expect(t, `config.toml needs [functions.${name}]`).not.toBeNull();
    expect(setting(t, 'enabled')).toBe('true');
    expect(setting(t, 'verify_jwt')).toBe('false');
  });
});
