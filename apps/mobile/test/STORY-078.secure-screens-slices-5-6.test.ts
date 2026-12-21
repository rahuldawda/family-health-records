// STORY-078 AC5 (FLAG_SECURE, OD-020, SR-16) and S5-0b: every screen that draws a record is secure, including every screen slices 5 and 6 add. S5-0b adds all their names to
// apps/mobile/src/secure-screens.ts at once, so no track can ship a screen that is missing from the list. Two rules are tested:
//   1. the screens that are NOT secure are exactly the ones before an account exists and the public policy (a closed list; a new screen is secure unless the qa-lead and security say otherwise);
//   2. the names below (NAVIGATION.md screen ids UP, VR, DF, TR, DM, EC, VS, and Trash, Medicines, Insurance, Help) are valid screen names and secure.
// Contract: docs/testing/s5/S5-0b.md. No device: the window is a fake.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { SECURE_SCREENS, createScreenSecurity, type ScreenName } from '../src/secure-screens.ts';

const NOT_SECURE = ['boot', 'signin', 'inviteOnly', 'useInvite', 'policy', 'invite', 'problem', 'consent', 'joining'] as const;
/** The names slices 5 and 6 add (one per screen or flow of NAVIGATION.md section 3; sheets are part of their screen). Typed, so a name missing from ScreenName fails the type check. */
const NEW_SCREENS = [
  'addReport', 'whoIsThisFor', 'cameraAccess', 'yourPages', 'gettingReady', 'checkBeforeSaving', 'importMany', 'saved', 'sharedToApp', 'notOptimised',
  'valuesToCheck', 'checkValue', 'unreadableRow', 'reportChecked',
  'reports', 'report', 'reportPage', 'editDetails', 'trends', 'trend', 'addTest',
  'doctorMode', 'doctorTrend', 'doctorPage',
  'emergencyWho', 'emergencyCard', 'emergencyEdit', 'emergencyAbout', 'visitSummary', 'trash', 'medicines', 'insurance', 'help',
] as const satisfies readonly ScreenName[];

const source = readFileSync(fileURLToPath(new URL('../src/secure-screens.ts', import.meta.url)), 'utf8');
const declared = [...(/export type ScreenName =([^;]+);/.exec(source)?.[1] ?? '').matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1]!);

describe('STORY-078 AC5 the closed list of screens that are not secure', () => {
  it('STORY-078 AC5 the type has the names, and the screens outside SECURE_SCREENS are exactly those before an account exists and the public policy', () => {
    expect(declared.length).toBeGreaterThan(NOT_SECURE.length + NEW_SCREENS.length);
    expect(declared.filter((n) => !SECURE_SCREENS.has(n as ScreenName)).sort()).toEqual([...NOT_SECURE].sort());
  });
  it('STORY-078 AC5 SECURE_SCREENS holds no name that the type does not have', () => {
    for (const n of SECURE_SCREENS) expect(declared, n).toContain(n);
  });
});

describe('S5-0b every screen of slices 5 and 6 is in the list, and draws behind FLAG_SECURE', () => {
  it('S5-0b the type and the secure set both have all of them (a list of %d names)', () => {
    expect(NEW_SCREENS.length).toBeGreaterThanOrEqual(30);
    for (const n of NEW_SCREENS) { expect(declared, n).toContain(n); expect(SECURE_SCREENS.has(n), n).toBe(true); }
    expect(new Set(NEW_SCREENS).size).toBe(NEW_SCREENS.length);
  });
  it.each(NEW_SCREENS)('S5-0b going to %s takes the secure window, and the next secure screen does not enter again', async (name) => {
    const win = { enter: vi.fn(async () => true), leave: vi.fn(async () => {}) };
    const sec = createScreenSecurity(win as never);
    expect(await sec.show(name)).toBe(true);
    expect(win.enter, 'the window is taken on arrival').toHaveBeenCalledTimes(1);
    expect(await sec.show('home')).toBe(true);
    expect(win.enter).toHaveBeenCalledTimes(1);
    expect(win.leave).not.toHaveBeenCalled();
    await sec.show('signin');
    expect(win.leave).toHaveBeenCalledTimes(1);
  });
  it('S5-0b when the window cannot be made secure, a new screen is told not to draw records', async () => {
    const win = { enter: vi.fn(async () => false), leave: vi.fn(async () => {}) };
    expect(await createScreenSecurity(win as never).show('report')).toBe(false);
  });
});
