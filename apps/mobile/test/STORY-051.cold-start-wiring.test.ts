// STORY-051: the Android app uses the two protections against a server that never answers (packages/core: STORY-051.cold-start-no-answer). services.ts and AppRoot.tsx need
// native modules, so their source is read, as STORY-080.http-cache does.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

describe('STORY-051 the app start is wired to never wait for ever', () => {
  it('STORY-051 the family API gets a limit for the reads the start waits for', () => {
    expect(source('services.ts')).toMatch(/createFamilyApi\(\{[^}]*startupTimeoutMs: 10_000,/s);
  });
  it('STORY-051 the disclaimer step before Home asks `due`, which trusts this phone\'s confirmation without a request', () => {
    const app = source('AppRoot.tsx');
    expect(app).toContain('await disclaimerAck.due(me)');
  });
});
