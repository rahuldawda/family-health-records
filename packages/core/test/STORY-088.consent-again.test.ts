// STORY-088 AC12: after "Keep my account" the person agrees again; the client sends both text versions to record_my_consent_again and maps the server's codes.
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const api = (res: { status: number; json?: unknown } | Error) => {
  const calls: { url: string; body: unknown }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    if (res instanceof Error) throw res;
    return { ok: res.status < 300, status: res.status, json: async () => res.json ?? {} };
  }) as unknown as typeof fetch;
  return { calls, family: createFamilyApi({ url: 'https://p.example.test', publishableKey: 'k', fetchFn }) };
};
const v = { privacyTextVersion: 'privacy-v1', familyTextVersion: 'family-v1' };

describe('STORY-088 AC12 record_my_consent_again', () => {
  it('STORY-088 AC12 sends both versions to the function and answers ok', async () => {
    const a = api({ status: 200, json: true });
    expect(await a.family.recordConsentAgain('t', v)).toEqual({ ok: true });
    expect(a.calls[0]).toEqual({ url: 'https://p.example.test/rest/v1/rpc/record_my_consent_again', body: { p_privacy_text_version: 'privacy-v1', p_family_text_version: 'family-v1' } });
  });
  it.each(['consent_missing', 'deletion_open', 'not_allowed'])('STORY-088 AC12 the server code %s comes back as it is', async (code) => {
    expect(await api({ status: 400, json: { message: code } }).family.recordConsentAgain('t', v)).toEqual({ ok: false, code });
  });
  it('STORY-088 AC12 a network failure is offline, anything else is failed', async () => {
    expect(await api(new TypeError('x')).family.recordConsentAgain('t', v)).toEqual({ ok: false, code: 'offline' });
    expect(await api({ status: 500, json: {} }).family.recordConsentAgain('t', v)).toEqual({ ok: false, code: 'failed' });
  });
});
