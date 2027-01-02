// S5-A7: the native side of "Add a report", wired once and loaded only when the flow is used (so Vitest and the web never load it). The intake is the FhrIntake module's (android-dev, modules/fhr-intake, files/inbox);
// the strip and the other engines are S5-A5's (FhrPdf); the picker is expo-document-picker, called by picker.ts with `copyToCacheDirectory: false`.
import { Platform } from 'react-native';
import { createIntake, type Intake } from './intake.ts';
import { logSaveStep, phoneUpload, putStepOf, type PhoneDeps, type PhoneUpload } from './ports.ts';
import type { PickerPort } from './picker.ts';
import { DEFAULT_LIMITS } from '@fhr/core/pdf/limits';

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
  const picker = require('expo-document-picker') as typeof import('expo-document-picker');
  const { fhrIntake } = require('../../modules/fhr-intake/index.ts') as typeof import('../../modules/fhr-intake/index.ts');
  const { appInfo } = require('../../modules/fhr-app-info/index.ts') as typeof import('../../modules/fhr-app-info/index.ts');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const mod = n.native();
  const deps = n.nativeDeps();
  const engines = n.createNativeEngines();
  // Cancel, the lock and a sign-out all call `stopEngines`: it ends the service call that is running and, by this signal, the JavaScript that would start the next one. A file's first step is its strip, with no list of pages.
  let job = new AbortController();
  cached = {
    // our own authorities are refused as a source (a confused deputy), so the id is the running app's, not a constant
    intake: createIntake({ native: fhrIntake, packageName: appInfo.packageName(), maxInputBytes: DEFAULT_LIMITS.maxInputBytes }),
    picker: { getDocumentAsync: (o) => picker.getDocumentAsync(o) },
    upload: (d) => phoneUpload({
      ...d,
      engines: { prepare: (path, opts) => { if (!opts?.keepPages) job = new AbortController(); return engines.prepare(path, { ...opts, signal: job.signal }); }, positioned: (path) => engines.positioned(path), shrink: (cleaned) => engines.shrink(cleaned, { signal: job.signal }) },
      writeTemp: deps.writeTemp,
      digest: deps.digest,
      put: async (url, headers, bytes) => {
        try {
          const res = await fetch(url, { method: 'PUT', headers, body: bytes as Uint8Array<ArrayBuffer>, credentials: 'omit', cache: 'no-store' });
          if (!res.ok) logSaveStep(putStepOf(res.status));
          return res.ok;
        } catch { logSaveStep('put_network'); return false; } // the address and the error text are never logged
      },
    }),
    sweepEngineTemps: n.sweepEngineTemps,
    stopEngines: () => { job.abort(); return mod.stop(); },
  };
  return cached;
}
