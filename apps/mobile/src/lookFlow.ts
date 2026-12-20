/**
 * CM-1 on the gate screen (STORY-072): shown only while the gate has not failed. A failed About-you check (FS-1) always wins, so the age check is never
 * skipped on the error path; its retry starts the whole entry again.
 */
export function showLookSetup(screen: string, lookSetup: boolean, gateFailed: boolean): boolean {
  return screen === 'gate' && lookSetup && !gateFailed;
}
