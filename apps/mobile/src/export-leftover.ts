// STORY-087: the name of an export file that may be half written, kept on the phone from before its first byte until the file is whole or removed.
// If Android ends the app during an export, or the file cannot be removed, the next start says so. The name holds the scope and the day: no name of a person, no health data.
export interface LeftoverNote { read(): Promise<string | null>; write(name: string): Promise<void>; clear(): Promise<void> }
/** Noted when the file's name cannot be read. */
export const NO_NAME = '-';

/** One name a line: a new export must not write over the name of an older file that nobody has been told about. The same name can stand twice (two folders). */
export const namesIn = (kept: string | null): string[] => (kept ?? '').split('\n').filter((n) => n !== '');

// one change at a time for each store: a change reads the list first, and two exports can overlap for a moment
const turns = new WeakMap<LeftoverNote, Promise<void>>();
/** A store that never answers holds up nothing for longer than this. */
export const NOTE_TIMEOUT_MS = 5_000;
function limited(work: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([work, new Promise<void>((r) => { timer = setTimeout(r, NOTE_TIMEOUT_MS); })]).finally(() => { clearTimeout(timer); });
}
function inTurn(note: LeftoverNote, change: () => Promise<void>): Promise<void> {
  const next = (turns.get(note) ?? Promise.resolve()).then(() => limited(change())).catch(() => {});
  turns.set(note, next);
  return next;
}
const keep = (note: LeftoverNote, names: string[]) => (names.length === 0 ? note.clear() : note.write(names.join('\n')));

/** Never rejects: an export goes on without its note. A list that cannot be read counts as empty here, so that at least the new name is kept. */
export const addLeftover = (note: LeftoverNote, name: string): Promise<void> => inTurn(note, async () => {
  await keep(note, [...namesIn(await note.read().catch(() => null)), name]);
});

/** Takes each name out once. A list that cannot be read stays as it is. */
export const removeLeftovers = (note: LeftoverNote, gone: readonly string[]): Promise<void> => inTurn(note, async () => {
  const names = namesIn(await note.read());
  for (const g of gone) { const at = names.indexOf(g); if (at >= 0) names.splice(at, 1); }
  await keep(note, names);
});
