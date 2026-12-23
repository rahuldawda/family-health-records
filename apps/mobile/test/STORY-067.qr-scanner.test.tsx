// STORY-067 AC10 (developer tests, Android): the QR scanner button on "Use an invite", the native module's JS side, and what the Kotlin side declares.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QrScanResult } from '@fhr/core';

const state = vi.hoisted(() => ({ cells: [] as { v: unknown }[], at: 0, native: null as null | (() => Promise<string>) }));
vi.mock('react', async (real) => ({
  ...(await real<typeof import('react')>()),
  useState: (init: unknown) => { const i = state.at++; state.cells[i] ??= { v: init }; const c = state.cells[i]!; return [c.v, (n: unknown) => { c.v = n; }]; },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('../src/kit.tsx', () => ({ Screen: 'Screen', BackButton: 'BackButton', Button: 'Button', Title: 'Title', Body: 'Body', Banner: 'Banner', useColors: () => ({}) }));
vi.mock('expo', () => ({ requireNativeModule: () => { if (!state.native) throw new Error('no module'); return { scan: state.native }; } }));
const { UseInviteScreen } = await import('../src/InviteScreens.tsx');
const { qrScanner } = await import('../modules/fhr-qr-scanner/index.ts');

type El = { props: Record<string, unknown> & { children?: unknown } };
const find = (n: unknown, id: string): El | null => {
  if (!n || typeof n !== 'object') return null;
  if (Array.isArray(n)) return n.reduce<El | null>((f, x) => f ?? find(x, id), null);
  const el = n as El;
  if (el.props?.testID === id) return el;
  return find(el.props?.children, id) ?? find(el.props?.footer, id) ?? find(el.props?.header, id);
};

const token = 'A'.repeat(43);
const link = `https://fhr.example.test/join#t=${token}`;
const onToken = vi.fn();
function screen(scanQr: (() => Promise<QrScanResult>) | null) {
  const draw = () => { state.at = 0; return UseInviteScreen({ allowedOrigins: ['https://fhr.example.test'], onToken, onBack: () => {}, ...(scanQr ? { scanner: { scanQr } } : {}) }) as unknown as El; };
  const scan = async () => { (find(draw(), 'invite-scan-qr')!.props.onPress as () => void)(); await new Promise((r) => setTimeout(r, 0)); return draw(); };
  return { draw, scan };
}
const answer = (r: QrScanResult) => screen(async () => r);

beforeEach(() => { state.cells = []; state.native = null; onToken.mockReset(); });

describe('STORY-067 AC10 the scan button', () => {
  it('STORY-067 AC10 a scanned invite goes on as a pasted one does', async () => {
    await answer({ kind: 'code', text: link }).scan();
    expect(onToken).toHaveBeenCalledExactlyOnceWith(token);
  });
  it('STORY-067 AC10 another code says it is not an invite and opens nothing', async () => {
    const after = await answer({ kind: 'code', text: 'https://evil.example.test/' }).scan();
    expect(find(after, 'invite-scan-error')!.props.children).toBe('signin.scan.notInvite');
    expect(onToken).not.toHaveBeenCalled();
  });
  it('STORY-067 AC10 cancel shows nothing and leaves paste usable', async () => {
    const s = answer({ kind: 'cancelled' });
    const after = await s.scan();
    expect(find(after, 'invite-scan-error')).toBeNull();
    (find(s.draw(), 'invite-link-input')!.props.onChangeText as (v: string) => void)(link);
    (find(s.draw(), 'invite-link-use')!.props.onPress as () => void)();
    expect(onToken).toHaveBeenCalledExactlyOnceWith(token);
  });
  it('STORY-067 AC10 no camera, camera off or no scanner part: a message, paste still usable, and a second try is possible', async () => {
    const s = answer({ kind: 'unavailable' });
    const after = await s.scan();
    expect(find(after, 'invite-scan-error')!.props.children).toBe('signin.scan.unavailable');
    expect(find(after, 'invite-link-input')).not.toBeNull();
    expect(find(after, 'invite-scan-qr')!.props.disabled).toBeFalsy();
  });
  it('STORY-067 AC10 the message goes when the person starts typing', async () => {
    const s = answer({ kind: 'unavailable' });
    await s.scan();
    (find(s.draw(), 'invite-link-input')!.props.onChangeText as (v: string) => void)('h');
    expect(find(s.draw(), 'invite-scan-error')).toBeNull();
  });
  it('STORY-067 AC10 a second tap while the scanner is open does not open it again', async () => {
    const scanQr = vi.fn(() => new Promise<QrScanResult>(() => {}));
    const s = screen(scanQr);
    (find(s.draw(), 'invite-scan-qr')!.props.onPress as () => void)();
    expect(find(s.draw(), 'invite-scan-qr')!.props.disabled).toBe(true);
    expect(scanQr).toHaveBeenCalledOnce();
  });
});

describe('STORY-067 AC10 the native module, JS side', () => {
  it('STORY-067 AC10 a code comes back as text', async () => {
    state.native = async () => link;
    await expect(qrScanner.scanQr()).resolves.toEqual({ kind: 'code', text: link });
  });
  it('STORY-067 AC10 the cancelled code is a cancel', async () => {
    state.native = () => Promise.reject(Object.assign(new Error('x'), { code: 'cancelled' }));
    await expect(qrScanner.scanQr()).resolves.toEqual({ kind: 'cancelled' });
  });
  it.each(['unavailable', 'anything'])('STORY-067 AC10 the %s code is unavailable', async (code) => {
    state.native = () => Promise.reject(Object.assign(new Error('x'), { code }));
    await expect(qrScanner.scanQr()).resolves.toEqual({ kind: 'unavailable' });
  });
  it('STORY-067 AC10 a build without the module is unavailable', async () => {
    await expect(qrScanner.scanQr()).resolves.toEqual({ kind: 'unavailable' });
  });
});

describe('STORY-067 AC10 the Kotlin side, read as text (it is compiled in CI only)', () => {
  const at = (p: string) => readFileSync(resolve(import.meta.dirname, '../modules/fhr-qr-scanner', p), 'utf8');
  const kt = at('android/src/main/java/dev/fhr/qrscanner/FhrQrScannerModule.kt');
  const manifest = at('android/src/main/AndroidManifest.xml');
  it('STORY-067 AC10 QR codes only, and no camera or other permission', () => {
    expect(kt).toContain('setBarcodeFormats(Barcode.FORMAT_QR_CODE)');
    expect(manifest).not.toContain('uses-permission');
    expect(manifest).toContain('android:value="barcode_ui"');
    expect(at('android/build.gradle')).toContain('com.google.android.gms:play-services-code-scanner:16.1.0');
  });
  it('STORY-067 AC10 AC13 nothing is logged and nothing is opened', () => {
    expect(kt).not.toMatch(/\bLog\.|println|startActivity|Intent\b/);
  });
  it('STORY-067 AC10 the module name matches', () => {
    expect(kt).toContain('Name("FhrQrScanner")');
    expect(at('expo-module.config.json')).toContain('dev.fhr.qrscanner.FhrQrScannerModule');
  });
});
