// The in-app QR scanner for invites (STORY-067 AC10, AC13). What a camera reads is untrusted: it goes through the same parser as a pasted link
// (parsePastedInvite, exact origin, path /join, token in the fragment) and nothing else is ever opened. The code's text and the token are never logged or kept.
import { parsePastedInvite } from './invite-link.ts';

/** What the phone's scanner reports. `unavailable` covers every reason it could not scan: no camera, camera off, no Play services, scanner part not yet downloaded. */
export type QrScanResult = { kind: 'code'; text: string } | { kind: 'cancelled' } | { kind: 'unavailable' };

/** Implemented on Android by modules/fhr-qr-scanner. QR codes only. */
export interface QrScannerPort { scanQr(): Promise<QrScanResult> }

export type InviteScanOutcome = { kind: 'invite'; token: string } | { kind: 'not_invite' } | { kind: 'cancelled' } | { kind: 'unavailable' };

export async function scanInvite(scanner: QrScannerPort, o: { allowedOrigins: readonly string[] }): Promise<InviteScanOutcome> {
  let r: QrScanResult;
  try { r = await scanner.scanQr(); } catch { return { kind: 'unavailable' }; }
  if (r.kind !== 'code') return { kind: r.kind };
  const found = parsePastedInvite(r.text, o);
  return found ? { kind: 'invite', token: found.token } : { kind: 'not_invite' };
}
