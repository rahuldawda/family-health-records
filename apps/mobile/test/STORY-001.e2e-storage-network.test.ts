// STORY-001 (S5-A7 E2E build): the signed upload URL points at the test S3 stand-in, so the test build may use plain HTTP to its address as well as to 10.0.2.2, only for a dotted IPv4 address given by CI, and the save steps log
// one registered code each (never a URL or a name). Synthetic data only.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { networkSecurityConfigXml, storageHostFrom } from '../plugins/with-e2e-network.ts';
import { logSaveStep, putStepOf } from '../src/upload/ports.ts';

describe('STORY-001 the test build may reach the S3 stand-in over plain HTTP', () => {
  it('STORY-001 the storage host is a second exact domain; none, or text that is not an address, adds nothing', () => {
    expect(networkSecurityConfigXml('172.18.0.1')).toContain('<domain includeSubdomains="false">172.18.0.1</domain>'); expect(networkSecurityConfigXml(null).match(/<domain /g)).toHaveLength(1);
    expect(storageHostFrom('172.18.0.1')).toBe('172.18.0.1'); for (const bad of [undefined, '', 'example.com', '1.2.3', '172.18.0.1/x', '<x>']) expect(storageHostFrom(bad)).toBeNull();
  });
});

describe('STORY-001 each failing step of the save logs one registered code', () => {
  it('STORY-001 every step code is registered, the status classes map as said, and the line holds a code and nothing else', () => {
    const reg = JSON.parse(readFileSync(new URL('../../../packages/core/src/log-codes.json', import.meta.url), 'utf8')) as { events: string[]; errorCodes: string[] };
    const steps = ['create_failed', 'create_network', 'pages_failed', 'pages_network', 'put_network', 'put_http_4xx', 'put_http_5xx', 'put_http_other', 'complete_invalid', 'complete_failed', 'complete_network'] as const;
    const lines: string[] = []; const spy = vi.spyOn(console, 'info').mockImplementation((...a: unknown[]) => { lines.push(JSON.stringify(a)); });
    for (const s of steps) logSaveStep(s); spy.mockRestore();
    expect(lines).toHaveLength(steps.length); for (const [i, s] of steps.entries()) { expect(reg.errorCodes).toContain(`upload_${s}`); expect(lines[i]).toContain(`upload_${s}`); expect(lines[i]).not.toMatch(/https?:|content:|\.pdf/i); }
    expect(reg.events).toContain('upload_failed'); expect([403, 404, 500, 503, 302].map(putStepOf)).toEqual(['put_http_4xx', 'put_http_4xx', 'put_http_5xx', 'put_http_5xx', 'put_http_other']);
  });
});
