// TalkBack focus (design G): each new step puts accessibility focus on its title, and Cancel, Done and a cancelled picker put it back on "Add a report". Plain TypeScript over the two react-native calls, so it is tested without a device.
export interface FocusDeps { handleOf(node: unknown): number | null; setFocus(handle: number): void }
/** Moves accessibility focus to `node`; never throws, and does nothing for a node that is not on the screen. */
export function focusNode(deps: FocusDeps, node: unknown): boolean {
  try {
    if (node === null || node === undefined) return false;
    const h = deps.handleOf(node);
    if (typeof h !== 'number') return false;
    deps.setFocus(h);
    return true;
  } catch { return false; }
}
