// STORY-067 AC10 (developer tests): a scanned QR code is untrusted input. It is accepted only as the paste path accepts a link.
import { describe, expect, it } from 'vitest';
import { scanInvite, type QrScanResult } from '../src/index.ts';

const origins = ['https://fhr.example.test'];
const token = 'A'.repeat(43);
const link = `https://fhr.example.test/join#t=${token}`;
const run = (r: QrScanResult) => scanInvite({ scanQr: async () => r }, { allowedOrigins: origins });

describe('STORY-067 AC10 a scanned code', () => {
  it('STORY-067 AC10 an invite link of our origin gives its token', async () => {
    await expect(run({ kind: 'code', text: link })).resolves.toEqual({ kind: 'invite', token });
  });
  it.each([
    ['another site', `https://evil.example.test/join#t=${token}`],
    ['our origin over http', `http://fhr.example.test/join#t=${token}`],
    ['another path', `https://fhr.example.test/x#t=${token}`],
    ['the token in the query', `https://fhr.example.test/join?t=${token}`],
    ['a short token', 'https://fhr.example.test/join#t=abc'],
    ['a javascript link', 'javascript:alert(1)'],
    ['an intent link', 'intent://join#Intent;scheme=fhr;end'],
    ['our own debug scheme', 'fhr://emergency'],
    ['plain text', 'hello'],
    ['nothing', ''],
    ['two different invites', `${link} https://fhr.example.test/join#t=${'B'.repeat(43)}`],
  ])('STORY-067 AC10 %s is not an invite', async (_n, text) => {
    await expect(run({ kind: 'code', text })).resolves.toEqual({ kind: 'not_invite' });
  });
  it('STORY-067 AC10 cancel and an unavailable scanner pass through', async () => {
    await expect(run({ kind: 'cancelled' })).resolves.toEqual({ kind: 'cancelled' });
    await expect(run({ kind: 'unavailable' })).resolves.toEqual({ kind: 'unavailable' });
  });
  it('STORY-067 AC10 AC13 a scanner that throws is unavailable, and its message goes nowhere', async () => {
    await expect(scanInvite({ scanQr: async () => { throw new Error(link); } }, { allowedOrigins: origins })).resolves.toEqual({ kind: 'unavailable' });
  });
});
