// STORY-096 AC5 (S5-0a): no crash-reporting, analytics or advertising SDK is installed anywhere in the repository (CLAUDE.md: no third-party analytics or
// advertising SDKs; no health data in crash reports). The deny-list below IS the check: it lives in this protected test, so adding a package to the list goes through
// the qa-lead and the team lead, and a developer cannot make a denied package pass by editing a list in `src`.
// What is scanned: every package.json of the workspace (all four dependency kinds and overrides), every package name in pnpm-lock.yaml (so a transitive install
// shows up), and the Gradle files of the app's own native modules. Contract: docs/testing/s5/S5-0a.md.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');

/** Exact package names. */
const DENIED_NAMES = [
  // crash reporting
  'sentry-expo', 'raven', 'raven-js', 'raven-for-redux', 'bugsnag-js', 'bugsnag-react-native', 'rollbar', 'rollbar-react-native', 'logrocket', 'logrocket-react', 'instabug-reactnative',
  'appcenter', 'appcenter-crashes', 'appcenter-analytics', 'react-native-appcenter', 'applicationinsights', 'newrelic', 'newrelic-react-native-agent', 'dd-trace', 'elastic-apm-node',
  'elastic-apm-rum', 'react-native-crashlytics', 'expo-firebase-core', 'expo-firebase-analytics', 'expo-firebase-recaptcha', 'firebase', 'firebase-admin',
  // analytics
  'analytics', 'analytics-node', 'amplitude-js', 'mixpanel', 'mixpanel-browser', 'mixpanel-react-native', 'posthog-js', 'posthog-node', 'posthog-react-native', 'plausible-tracker',
  'react-ga', 'react-ga4', 'ga-4-react', 'react-gtm-module', 'react-native-google-analytics-bridge', 'expo-analytics-amplitude', 'expo-analytics-segment', 'expo-facebook', 'heap-api',
  'react-hotjar', 'smartlook-client', 'react-native-smartlook', 'countly-sdk-web', 'countly-sdk-react-native-bridge', 'matomo-tracker', 'react-native-matomo', 'logrocket', 'fullstory',
  'react-native-segment', '@segment/analytics-react-native', 'react-native-flurry-analytics', 'react-native-branch', 'react-native-appsflyer', 'react-native-adjust', 'react-native-onesignal',
  'onesignal-expo-plugin', 'react-native-clarity', '@microsoft/react-native-clarity', 'expo-tracking-transparency', 'expo-ads-admob', 'expo-ads-facebook', 'react-native-admob', 'react-native-fbsdk-next',
  'react-native-fbsdk', 'react-native-facebook-ads', 'react-native-google-mobile-ads',
];
/** Whole scopes: every package of the scope is denied. */
const DENIED_SCOPES = [
  '@sentry', '@sentry-internal', '@bugsnag', '@datadog', '@honeybadger-io', '@rollbar', '@logrocket', '@newrelic', '@elastic', '@firebase', '@react-native-firebase', '@amplitude', '@segment', '@analytics',
  '@mixpanel', '@posthog', '@vercel/analytics', '@vercel/speed-insights', '@fullstory', '@hotjar', '@statsig', '@adjust', '@appsflyer',
  '@microsoft/applicationinsights', '@microsoft/appcenter', '@react-native-google-mobile-ads', '@invertase/react-native-google-ads', '@react-native-ads', '@instabug', '@countly', '@onesignal',
  '@react-native-community/google-analytics', '@amplitude', '@launchdarkly/observability', '@highlight-run', '@openreplay', '@clarity-js', '@microsoft/clarity',
];
/** Gradle and Maven coordinates (substring match on a dependency or plugin line). `com.facebook.react` and `com.facebook.fresco` are React Native itself and are not here. */
const DENIED_MAVEN = [
  'com.google.firebase', 'com.google.gms:google-services', 'com.google.gms.google-services', 'com.google.android.gms:play-services-ads', 'com.google.android.gms:play-services-analytics',
  'com.google.android.gms:play-services-measurement', 'com.google.android.gms.ads', 'io.sentry', 'com.bugsnag', 'com.microsoft.appcenter', 'com.crashlytics', 'io.fabric', 'com.mixpanel',
  'com.amplitude', 'com.segment', 'com.datadoghq', 'com.facebook.android', 'com.onesignal', 'com.adjust', 'com.appsflyer', 'io.branch', 'com.newrelic', 'com.posthog', 'com.instabug',
  'com.flurry', 'com.countly', 'com.smartlook', 'com.microsoft.clarity', 'com.google.android.ump', 'com.applovin', 'com.unity3d.ads', 'com.ironsource', 'com.vungle', 'com.inmobi',
];

/** The denied entry that matches a package name, or null. Scope matches are on the scope's own segment: "@sentry/x" is denied, "@sentryfake/x" and "x-sentry" are not. */
export function deniedPackage(name: string): string | null {
  if (DENIED_NAMES.includes(name)) return name;
  for (const scope of DENIED_SCOPES) {
    const full = scope.includes('/');
    if (full ? name === scope || name.startsWith(`${scope}-`) || name.startsWith(`${scope}/`) : name.startsWith(`${scope}/`)) return scope;
  }
  return null;
}
export function deniedMaven(line: string): string | null {
  const t = line.trim();
  if (t.startsWith('//')) return null;
  return DENIED_MAVEN.find((c) => t.includes(c)) ?? null;
}

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.expo', '.turbo', 'coverage', 'playwright-report', 'test-results', 'private-fixtures', 'fixtures']);
function walk(dir: string, match: (name: string) => boolean, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, match, out);
    else if (match(name)) out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(ROOT, p).split(sep).join('/');

type Manifest = { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; optionalDependencies?: Record<string, string>; peerDependencies?: Record<string, string>;
  overrides?: Record<string, string>; resolutions?: Record<string, string>; pnpm?: { overrides?: Record<string, string> } };
export function manifestNames(m: Manifest): string[] {
  const maps = [m.dependencies, m.devDependencies, m.optionalDependencies, m.peerDependencies, m.overrides, m.resolutions, m.pnpm?.overrides];
  return maps.flatMap((x) => Object.keys(x ?? {})).map((k) => k.replace(/^(@?[^@]+)@.*$/, '$1'));
}
/** Package names of a pnpm lockfile text: the `packages:` entries ('name@version':) of every document in the file. */
export function lockNames(text: string): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(/^ {2}'?(@?[^@'\s:]+(?:\/[^@'\s:]+)?)@[^'\s]+'?:/gm)) names.add(m[1]!);
  return [...names];
}

describe('STORY-096 AC5 the matcher', () => {
  it.each(['@sentry/react-native', '@sentry/browser', 'sentry-expo', '@react-native-firebase/analytics', '@react-native-firebase/app', 'firebase', '@firebase/analytics', '@bugsnag/expo',
    'posthog-js', 'mixpanel-browser', '@amplitude/analytics-browser', '@segment/analytics-next', '@datadog/browser-rum', 'react-native-google-mobile-ads', 'expo-ads-admob', '@vercel/analytics', '@vercel/analytics-next',
    '@vercel/speed-insights', 'expo-firebase-analytics', 'react-ga4', 'logrocket', '@microsoft/applicationinsights-web', 'react-native-appsflyer', 'expo-tracking-transparency'])(
    'STORY-096 AC5 %s is denied', (name) => expect(deniedPackage(name)).not.toBeNull(),
  );
  it.each(['react', 'expo', 'expo-secure-store', 'expo-local-authentication', '@supabase/supabase-js', 'vitest', 'typescript', '@sentryfake/x', 'not-sentry', 'analytics-free', 'react-native-reanimated',
    '@vercel/blob', '@react-native-google-signin/google-signin', 'pg', 'qr', 'pdfjs-dist', '@expo/config-plugins', 'expo-modules-core'])(
    'STORY-096 AC5 %s is not denied', (name) => expect(deniedPackage(name)).toBeNull(),
  );
  it('STORY-096 AC5 a denied package is found in every dependency kind and in overrides, with or without a version range', () => {
    for (const kind of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'overrides', 'resolutions'] as const) {
      expect(manifestNames({ [kind]: { '@sentry/react-native': '^6.0.0', react: '19.0.0' } }).filter((n) => deniedPackage(n))).toEqual(['@sentry/react-native']);
    }
    expect(manifestNames({ pnpm: { overrides: { firebase: '1.0.0' } } }).filter((n) => deniedPackage(n))).toEqual(['firebase']);
  });
  it('STORY-096 AC5 the lockfile reader finds scoped, plain and peer-suffixed entries', () => {
    const text = "packages:\n\n  '@sentry/core@8.0.0':\n    resolution: {}\n\n  posthog-js@1.2.3:\n    resolution: {}\n\n  'react-dom@19.0.0(react@19.0.0)':\n    resolution: {}\n\nsnapshots:\n\n  '@sentry/core@8.0.0': {}\n";
    expect(lockNames(text).sort()).toEqual(['@sentry/core', 'posthog-js', 'react-dom']);
  });
  it.each(['implementation "com.google.firebase:firebase-analytics:21.0.0"', "classpath 'com.google.gms:google-services:4.4.0'", "id 'com.google.gms.google-services'", 'implementation("io.sentry:sentry-android:7.0.0")',
    "implementation 'com.google.android.gms:play-services-ads:23.0.0'", 'implementation "com.facebook.android:facebook-android-sdk:16.0.0"'])('STORY-096 AC5 the Gradle line %s is denied', (line) => {
    expect(deniedMaven(line)).not.toBeNull();
  });
  it.each(['implementation "com.facebook.react:react-android"', "implementation 'androidx.core:core-ktx:1.12.0'", '// implementation "io.sentry:sentry-android:7.0.0"',
    "implementation 'com.google.android.gms:play-services-auth:21.0.0'"])('STORY-096 AC5 the Gradle line %s is not denied', (line) => {
    expect(deniedMaven(line)).toBeNull();
  });
});

describe('STORY-096 AC5 the repository today', () => {
  const manifests = walk(ROOT, (n) => n === 'package.json');
  it('STORY-096 AC5 the scan finds the workspace (so it cannot pass by looking in the wrong place)', () => {
    const found = manifests.map(rel);
    for (const p of ['package.json', 'apps/web/package.json', 'apps/mobile/package.json', 'packages/core/package.json', 'backend/supabase/package.json', 'ops/package.json']) expect(found).toContain(p);
    expect(lockNames(readFileSync(join(ROOT, 'pnpm-lock.yaml'), 'utf8')).length).toBeGreaterThan(300);
  });

  it('STORY-096 AC5 no package.json lists a crash-reporting, analytics or advertising package', () => {
    const hits = manifests.flatMap((f) => manifestNames(JSON.parse(readFileSync(f, 'utf8')) as Manifest).filter((n) => deniedPackage(n)).map((n) => `${rel(f)}: ${n}`));
    expect(hits).toEqual([]);
  });

  it('STORY-096 AC5 pnpm-lock.yaml installs none either, directly or as a dependency of another package', () => {
    const hits = lockNames(readFileSync(join(ROOT, 'pnpm-lock.yaml'), 'utf8')).filter((n) => deniedPackage(n));
    expect(hits).toEqual([]);
  });

  it('STORY-096 AC5 no Gradle file of the app pulls in a Firebase, Sentry, Crashlytics, analytics or ads library', () => {
    const gradle = walk(join(ROOT, 'apps'), (n) => /^(build|settings)\.gradle(\.kts)?$/.test(n));
    const hits = gradle.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => deniedMaven(l)).map((l) => `${rel(f)}: ${l.trim()}`));
    expect(hits).toEqual([]);
  });

  it('STORY-096 AC5 the app manifest and config name no analytics or ads service (meta-data keys, Expo plugins)', () => {
    const files = [...walk(join(ROOT, 'apps'), (n) => n === 'AndroidManifest.xml' || n === 'app.config.ts' || n === 'app.json'), ...walk(join(ROOT, 'apps/mobile/plugins'), () => true)];
    const bad = /firebase|crashlytics|sentry|google_analytics|analytics_collection|com\.google\.android\.gms\.ads|APPLICATION_ID.*ca-app-pub|admob|appsflyer|onesignal|bugsnag|mixpanel|amplitude|posthog/i;
    const hits = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => bad.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => `${rel(f)}: ${l.trim().slice(0, 80)}`));
    expect(hits).toEqual([]);
  });
});
