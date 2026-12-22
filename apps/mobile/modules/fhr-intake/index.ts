// JS side of the Android intake module (S5-A7, docs/security/S5-A7-plan.md R2): `fhrIntake` is the `native` port that `createIntake` (apps/mobile/src/upload/intake.ts) takes. The shapes are in port.ts.
// `expo` is required inside the loader, typed locally, so importing this file in a Node-side test cannot pull the Expo global types into the Node typecheck (as src/engine-temps.ts does).
import { createFhrIntake, type IntakeNative, type Raw } from './port.ts';

export type { CopyIntakeResult, IntakeKind, IntakeNative, IntakeRefusal, WebpToPngResult } from './port.ts';
export const fhrIntake: IntakeNative = createFhrIntake(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireNativeModule } = require('expo') as { requireNativeModule<T>(name: string): T };
  return requireNativeModule<Raw>('FhrIntake');
});
