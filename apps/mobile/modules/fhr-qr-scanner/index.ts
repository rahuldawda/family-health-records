// JS side of the QR scanner module (STORY-067 AC10): Google's code scanner in Play services, so the app asks for no camera permission (docs/adr/ADR-013-invite-qr-scanner.md).
// The native module is looked up on each call, so a missing module cannot break startup. No native message is passed on: it could hold what was scanned.
import { requireNativeModule } from 'expo';
import type { QrScannerPort } from '@fhr/core';

interface Native { scan(): Promise<string> }

export const qrScanner: QrScannerPort = {
  async scanQr() {
    try {
      return { kind: 'code', text: await requireNativeModule<Native>('FhrQrScanner').scan() };
    } catch (e) {
      return { kind: (e as { code?: string } | null)?.code === 'cancelled' ? 'cancelled' : 'unavailable' };
    }
  },
};
