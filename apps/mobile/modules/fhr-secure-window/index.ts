// JS side of the secure-window module. The native module is looked up on first call, so a missing module cannot break startup; the call then
// rejects and createSecureWindow().enter() reports false, which keeps record screens blank (fail closed).
import { requireNativeModule } from 'expo';

interface Native { setSecure(on: boolean): Promise<void> }

export function setSecure(on: boolean): Promise<void> {
  try {
    return requireNativeModule<Native>('FhrSecureWindow').setSecure(on);
  } catch (e) {
    return Promise.reject(e);
  }
}
