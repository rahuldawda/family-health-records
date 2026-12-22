// Undo after "Delete page" (design ruling 2): the page leaves the list at once, but its copy is kept (the host has not discarded it) until the note ends or the flow closes. Pure list moves, tested without a device.
export interface Removed<T> { item: T; index: number }
export function removeAt<T>(list: readonly T[], n: number): { rest: T[]; removed: Removed<T> | null } {
  const index = n - 1;
  if (!Number.isInteger(n) || index < 0 || index >= list.length) return { rest: [...list], removed: null };
  return { rest: list.filter((_, i) => i !== index), removed: { item: list[index]!, index } };
}
/** Puts the page back at its place (or at the end when the list is shorter now). */
export function restore<T>(list: readonly T[], r: Removed<T>): T[] {
  const a = [...list]; a.splice(Math.min(r.index, a.length), 0, r.item); return a;
}
