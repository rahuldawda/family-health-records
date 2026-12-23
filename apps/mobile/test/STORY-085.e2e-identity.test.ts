import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const flowsDir = resolve(import.meta.dirname, '../../../e2e/mobile');
const load = async (flag?: string) => {
  vi.resetModules();
  if (flag === undefined) delete process.env.EXPO_PUBLIC_E2E_STANDIN; else process.env.EXPO_PUBLIC_E2E_STANDIN = flag;
  return await import('../app.config.ts');
};

describe('STORY-085 the E2E build cannot be mistaken for the real app', () => {
  const before = process.env.EXPO_PUBLIC_E2E_STANDIN;
  afterEach(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_E2E_STANDIN; else process.env.EXPO_PUBLIC_E2E_STANDIN = before;
  });

  it('STORY-085 the E2E build has its own launcher name; a build without the flag keeps the app name', async () => {
    expect((await load('1')).default.name).toBe('FHR TEST BUILD');
    expect((await load()).default.name).toBe('Family Health Records');
    expect((await load('0')).default.name).toBe('Family Health Records');
  });

  it('STORY-085 the E2E package id is pinned, and every Maestro flow launches that id', async () => {
    const { default: e2e, E2E_PACKAGE_ID } = await load('1');
    expect(e2e.android?.package).toBe(E2E_PACKAGE_ID);
    const flows = readdirSync(flowsDir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.yaml'));
    expect(flows.length).toBeGreaterThan(20);
    const wrong = flows.filter((f) => /^appId: *(.+)$/m.exec(readFileSync(join(flowsDir, f), 'utf8'))?.[1]?.trim() !== E2E_PACKAGE_ID);
    expect(wrong).toEqual([]);
  });
});
