// STORY-067 AC10 (developer tests, release): a setting that is given and unusable stops the build and the web deploy; one that is absent leaves the link off.
import { describe, expect, it } from 'vitest';
import { appLinkProblem, PLACEHOLDER_PACKAGE, withAppLink } from '../app-link.ts';

const FP = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase();
// the Expo template's debug.keystore, read with keytool on 25 Dec 2026; its private key ships with every template
const TEST_KEY = 'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';
const env = { EXPO_PUBLIC_WEB_ORIGIN: 'https://fhr.example.test', ANDROID_APP_LINK_CERT_SHA256: FP };
const pkg = 'org.example.family';

describe('STORY-067 AC10 an unusable App Link setting fails', () => {
  it.each([
    ['not set', { EXPO_PUBLIC_WEB_ORIGIN: env.EXPO_PUBLIC_WEB_ORIGIN }, pkg],
    ['blank', { ...env, ANDROID_APP_LINK_CERT_SHA256: '  ' }, pkg],
    ['usable', env, pkg],
    ['two, comma separated', { ...env, ANDROID_APP_LINK_CERT_SHA256: `${FP}, ${FP}` }, pkg],
    ['usable while the package is the placeholder', env, PLACEHOLDER_PACKAGE],
  ] as const)('STORY-067 AC10 no problem: %s', (_n, e, p) => {
    expect(appLinkProblem(e, p)).toBeNull();
  });
  it.each([
    ['no colons (keytool output is AA:BB:...)', { ...env, ANDROID_APP_LINK_CERT_SHA256: FP.replaceAll(':', '') }, pkg],
    ['a SHA-1', { ...env, ANDROID_APP_LINK_CERT_SHA256: FP.slice(0, 59) }, pkg],
    ['only a comma', { ...env, ANDROID_APP_LINK_CERT_SHA256: ',' }, pkg],
    ['one good and one bad', { ...env, ANDROID_APP_LINK_CERT_SHA256: `${FP},nope` }, pkg],
    ['bad while the package is the placeholder', { ...env, ANDROID_APP_LINK_CERT_SHA256: 'AB:CD' }, PLACEHOLDER_PACKAGE],
    ['no web origin', { ANDROID_APP_LINK_CERT_SHA256: FP }, pkg],
    ['the public test key (security AS1)', { ...env, ANDROID_APP_LINK_CERT_SHA256: TEST_KEY }, pkg],
    ['the public test key beside a good one, lower case', { ...env, ANDROID_APP_LINK_CERT_SHA256: `${FP},${TEST_KEY.toLowerCase()}` }, pkg],
    ['an http web origin', { ...env, EXPO_PUBLIC_WEB_ORIGIN: 'http://fhr.example.test' }, pkg],
  ] as const)('STORY-067 AC10 a problem, and the value is not repeated: %s', (_n, e, p) => {
    const problem = appLinkProblem(e, p);
    expect(problem).toContain('ANDROID_APP_LINK_CERT_SHA256');
    expect(problem).not.toContain(e.ANDROID_APP_LINK_CERT_SHA256.length > 1 ? e.ANDROID_APP_LINK_CERT_SHA256 : FP);
    expect(() => withAppLink({ name: 'x', slug: 'x', android: { package: p } }, e)).toThrow(problem!);
  });
});
