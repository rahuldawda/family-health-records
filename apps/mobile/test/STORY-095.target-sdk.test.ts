// Unit: the resolved Expo config (app.config.ts or app.json evaluated by @expo/config) targets API 36.
import { resolve } from 'node:path';
import { getConfig } from '@expo/config';
import { describe, expect, it } from 'vitest';

const projectRoot = resolve(import.meta.dirname, '..');
const { exp } = getConfig(projectRoot, { skipSDKVersionRequirement: true });

function buildProperties(): { android?: Record<string, unknown> } {
  const plugin = (exp.plugins ?? []).find((p) => (Array.isArray(p) ? p[0] : p) === 'expo-build-properties');
  expect(plugin, 'plugin expo-build-properties must be configured').toBeDefined();
  expect(Array.isArray(plugin), 'expo-build-properties needs options').toBe(true);
  return (plugin as [string, { android?: Record<string, unknown> }])[1];
}

describe('STORY-095 AC1 Android target', () => {
  it('STORY-095 AC1 targetSdkVersion is 36', () => {
    expect(buildProperties().android?.targetSdkVersion).toBe(36);
  });

  it('STORY-095 AC1 compileSdkVersion is at least 36 (Expo SDK 58 libraries need 37)', () => {
    expect(buildProperties().android?.compileSdkVersion).toBeGreaterThanOrEqual(36);
  });

  it('STORY-095 AC1 the Android package is the placeholder dev.fhr.app that the Maestro flows use (OD-022 open)', () => {
    expect(exp.android?.package).toBe('dev.fhr.app');
  });

  it('STORY-095 AC1 the app declares no READ_MEDIA_*, READ_EXTERNAL_STORAGE or MANAGE_EXTERNAL_STORAGE permission in the config', () => {
    const declared = (exp.android?.permissions ?? []) as string[];
    for (const p of declared) expect(p).not.toMatch(/READ_MEDIA_|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|MANAGE_EXTERNAL_STORAGE/);
  });
});
