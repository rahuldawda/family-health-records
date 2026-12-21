// S5-A7: the native side of "Add a report", wired once and loaded only when the flow is used (so Vitest and the web never load it). The intake methods are the FhrPdf module's (android-dev, files/inbox);
// the strip and the other engines are S5-A5's; the picker is expo-document-picker, called by picker.ts with `copyToCacheDirectory: false`.
import { Platform } from 'react-native';
import { createIntake, type Intake, type IntakeNative } from './intake.ts';
import { phoneUpload, type PhoneDeps, type PhoneUpload } from './ports.ts';
import type { PickerPort } from './picker.ts';
import { DEFAULT_LIMITS } from '@fhr/core/pdf/limits';

/** The package of the app: our own authorities are refused as a source (a confused deputy). */
export const PACKAGE_NAME = 'dev.fhr.app';

export interface PhoneNative {
  intake: Intake;
  picker: PickerPort;
  upload(deps: Pick<PhoneDeps, 'api' | 'token'>): PhoneUpload;
  sweepEngineTemps(): Promise<void>;
  stopEngines(): Promise<void>;
}

let cached: PhoneNative | undefined;
/** Whether this build has the phone's upload (Android only: the web has its own). */
export const hasPhoneUpload = (): boolean => Platform.OS === 'android';

export function phoneNative(): PhoneNative {
  if (cached) return cached;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const n = require('../../modules/fhr-pdf/native.ts') as typeof import('../../modules/fhr-pdf/native.ts');
  const { decodeBase64Async } = require('../../modules/fhr-pdf/base64.ts') as typeof import('../../modules/fhr-pdf/base64.ts');
  const picker = require('expo-document-picker') as typeof import('expo-document-picker');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const mod = n.native();
  const intakeNative: IntakeNative = {
    copyIntake: (uri, maxBytes) => mod.copyIntake(uri, maxBytes),
    readInbox: async (path) => decodeBase64Async(await mod.readInbox(path)),
    removeInbox: (path) => mod.removeInbox(path),
    sweepInbox: () => mod.sweepInbox(),
  };
  const deps = n.nativeDeps();
  const engines = n.createNativeEngines();
  cached = {
    intake: createIntake({ native: intakeNative, packageName: PACKAGE_NAME, maxInputBytes: DEFAULT_LIMITS.maxInputBytes }),
    picker: { getDocumentAsync: (o) => picker.getDocumentAsync(o) },
    upload: (d) => phoneUpload({
      ...d,
      engines: { prepare: (path, opts) => engines.prepare(path, opts), positioned: (path) => engines.positioned(path) },
      writeTemp: deps.writeTemp,
      digest: deps.digest,
      put: async (url, headers, bytes) => {
        const res = await fetch(url, { method: 'PUT', headers, body: bytes as Uint8Array<ArrayBuffer>, credentials: 'omit', cache: 'no-store' });
        return res.ok;
      },
    }),
    sweepEngineTemps: n.sweepEngineTemps,
    stopEngines: () => mod.stop(),
  };
  return cached;
}
