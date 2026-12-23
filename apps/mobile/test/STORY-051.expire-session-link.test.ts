// STORY-051: the Maestro flow opens `fhr-e2e://expire-session`, so the E2E build needs its intent filter and a release build must not have it.
import { afterEach, describe, expect, it, vi } from 'vitest';

type Filter = { data: { $: Record<string, string> }[] };
type Manifest = { manifest: { application: { $: Record<string, string>; activity: { $: Record<string, string>; 'intent-filter'?: Filter[] }[] }[] } };

/** The app config as a build with this value of the E2E flag sees it, with every manifest plugin it added run over an empty manifest. */
async function manifestHosts(flag: string | undefined): Promise<string[]> {
  vi.resetModules();
  if (flag === undefined) vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', ''); else vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', flag);
  const { default: config } = await import('../app.config.ts');
  const mod = (config as { mods?: { android?: { manifest?: (c: unknown) => Promise<{ modResults: Manifest }> } } }).mods?.android?.manifest;
  if (!mod) return [];
  const manifest: Manifest = { manifest: { application: [{ $: { 'android:name': '.MainApplication' }, activity: [{ $: { 'android:name': '.MainActivity' } }] }] } };
  const out = await mod({ ...config, modResults: manifest, modRequest: { platform: 'android', modName: 'manifest', projectRoot: '.', platformProjectRoot: '.', introspect: true }, modRawConfig: config });
  return (out.modResults.manifest.application[0]!.activity[0]!['intent-filter'] ?? []).flatMap((f) => f.data.map((d) => `${d.$['android:scheme']}://${d.$['android:host']}`));
}
afterEach(() => { vi.unstubAllEnvs(); });

describe('STORY-051 the expire-session link', () => {
  it('STORY-051 the E2E build registers it', async () => {
    expect(await manifestHosts('1')).toContain('fhr-e2e://expire-session');
  });
  it('STORY-051 a build without the flag registers no such link, and no other test link', async () => {
    for (const flag of [undefined, '0', 'true']) expect((await manifestHosts(flag)).filter((h) => h.startsWith('fhr-e2e:')), String(flag)).toEqual([]);
  });
});
