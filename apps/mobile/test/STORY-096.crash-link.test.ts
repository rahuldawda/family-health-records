// STORY-096 AC4 (Android E2E build only): the crash link of the Maestro flow is read as it is written there, and AppRoot acts on it before any signed-in or invite handling, so a link that arrives AFTER sign-in
// (a Linking 'url' event, not the initial URL) still crashes the app once. The plugin must declare the link's host, or Android never hands the link to the app.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCrashLink } from '../src/crash-link.ts';
import { e2eIntentFilters } from '../plugins/with-e2e-network.ts';

const src = (f: string) => readFileSync(resolve(import.meta.dirname, '..', f), 'utf8');

describe('STORY-096 AC4 the crash link', () => {
  it('STORY-096 AC4 the first link of the Maestro flow: a message and a code that is not code-shaped', () => {
    const e = parseCrashLink('fhr-e2e://crash?message=Hemoglobin%2013.2%20g%2FdL&code=Total%20Cholesterol%20182') as (Error & { code?: string }) | null;
    expect(e).toBeInstanceOf(Error);
    expect(e!.message).toBe('Hemoglobin 13.2 g/dL');
    expect(e!.code).toBe('Total Cholesterol 182');
  });
  it('STORY-096 AC4 the second link: a code-shaped code, and a link with no query is a synthetic crash with no code', () => {
    expect((parseCrashLink('fhr-e2e://crash?message=x&code=sync_failed') as Error & { code?: string }).code).toBe('sync_failed');
    const bare = parseCrashLink('fhr-e2e://crash') as Error & { code?: string };
    expect(bare.message).toBe('synthetic crash');
    expect('code' in bare).toBe(false);
  });
  it('STORY-096 AC4 other links are not crash links', () => {
    for (const u of ['fhr-e2e://identity?name=owner', 'https://example.test/join', 'fhr-e2e://crashing', 'fhr://crash']) expect(parseCrashLink(u), u).toBeNull();
  });
  it('STORY-096 AC4 AppRoot handles it on every kind of link (initial or event), before the signed-in check and the invite parse', () => {
    const t = src('src/AppRoot.tsx');
    const crash = t.indexOf("url.startsWith('fhr-e2e://crash')");
    expect(crash).toBeGreaterThan(-1);
    expect(crash).toBeLessThan(t.indexOf('setHeld({ token: parsed.token, bound: signedInRef.current })'));
    expect(crash).toBeLessThan(t.indexOf('parseInviteLink(url'));
    expect(t).toContain('subscribeLinks(');          // every link of the run comes from early-links.ts (STORY-067)
    expect(t).toContain("else handleUrl(url, 'event');");
  });
  it('STORY-096 AC4 the E2E build declares the link\'s host, or Android does not deliver it', () => {
    const hosts = e2eIntentFilters().flatMap((f) => f.data.map((d) => `${d.$['android:scheme']}://${d.$['android:host']}`));
    expect(hosts).toContain('fhr-e2e://crash');
  });
});
