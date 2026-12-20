// STORY-096 AC5 (security review of S5-0a): two gaps in the protected deny-list test, covered here until the qa-lead folds them in.
// 1. `expo-insights` (Expo's usage analytics) is not on the protected list. 2. The Edge Functions import with `npm:` and `jsr:` specifiers, which are in no package.json.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
// Names only, like the protected test: crash reporting, analytics, advertising and attribution (a compact copy of its categories, plus expo-insights).
const DENIED = /^(?:@?sentry(?:[/-]|$)|@bugsnag|bugsnag|@react-native-firebase|firebase|@firebase|crashlytics|appcenter|@appcenter|rollbar|logrocket|@logrocket|@datadog|dd-trace|newrelic|@newrelic|applicationinsights|@microsoft\/applicationinsights|instabug|amplitude|@amplitude|mixpanel|@segment|analytics-(?:node|react-native)|posthog|react-ga|ga-4|react-gtm|react-native-google-analytics|hotjar|@hotjar|clarity|countly|matomo|@vercel\/analytics|flurry|react-native-google-mobile-ads|react-native-fbsdk|react-native-appsflyer|react-native-adjust|react-native-branch|onesignal|react-native-onesignal|expo-tracking-transparency|expo-insights)/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'node_modules') walk(p, out); } else if (/\.(ts|tsx|js|mjs)$/.test(n)) out.push(p);
  }
  return out;
}
/** Package names from `npm:` and `jsr:` specifiers (version and subpath removed). */
export function denoSpecifiers(source: string): string[] {
  return [...source.matchAll(/['"`](?:npm|jsr):(@?[^'"`/@]+(?:\/[^'"`/@]+)?)(?:@[^'"`/]*)?(?:\/[^'"`]*)?['"`]/g)].map((m) => m[1]!);
}

describe('STORY-096 AC5 the matcher', () => {
  it('STORY-096 AC5 denies expo-insights and the usual suspects, and allows what we use', () => {
    for (const n of ['expo-insights', '@sentry/react-native', 'firebase', '@amplitude/analytics-browser', 'posthog-js', 'expo-tracking-transparency']) expect(DENIED.test(n), n).toBe(true);
    for (const n of ['@supabase/supabase-js', 'expo-secure-store', 'react', '@fhr/core']) expect(DENIED.test(n), n).toBe(false);
  });
  it('STORY-096 AC5 reads npm: and jsr: specifiers, with versions and subpaths', () => {
    expect(denoSpecifiers("import a from 'npm:@supabase/supabase-js@2.120.1';\nimport b from \"jsr:@std/assert@1/equal\";\nimport c from 'npm:posthog-node';")).toEqual(['@supabase/supabase-js', '@std/assert', 'posthog-node']);
    expect(denoSpecifiers("const x = 'npm:@sentry/deno@8';")).toEqual(['@sentry/deno']);
  });
});

describe('STORY-096 AC5 the Edge Functions import no denied package', () => {
  const files = walk(join(ROOT, 'backend/supabase/functions'));
  const specifiers = files.flatMap((f) => denoSpecifiers(readFileSync(f, 'utf8')).map((s) => [f.slice(ROOT.length + 1), s] as const));
  it('STORY-096 AC5 the scan finds the specifiers that exist (so it cannot pass by reading nothing)', () => {
    expect(specifiers.some(([, s]) => s === '@supabase/supabase-js')).toBe(true);
  });
  it('STORY-096 AC5 none of them is on the deny-list', () => {
    expect(specifiers.filter(([, s]) => DENIED.test(s))).toEqual([]);
  });
  it('STORY-096 AC5 no package.json, import map or deno.json in the functions names a denied package', () => {
    const configs = readdirSync(join(ROOT, 'backend/supabase')).filter((n) => /^(deno|import_map)\.jsonc?$/.test(n));
    const names = [...readdirSync(join(ROOT, 'backend/supabase/functions')).filter((n) => /^(deno|import_map|package)\.jsonc?$/.test(n)).map((n) => join('functions', n)), ...configs]
      .flatMap((n) => [...readFileSync(join(ROOT, 'backend/supabase', n), 'utf8').matchAll(/"((?:npm|jsr):)?(@?[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)?)(?:@[^"]*)?"\s*:/g)].map((m) => m[2]!));
    expect(names.filter((s) => DENIED.test(s))).toEqual([]);
  });
});
