// STORY-087: the name of an export file that may be half written, kept on the phone from before its first byte until the file is whole or removed.
// If Android ends the app during an export, or the file cannot be removed, the next start says so. The name holds the scope, the day and the time: no name of a person, no health data.
export interface LeftoverNote { read(): Promise<string | null>; write(name: string): Promise<void>; clear(): Promise<void> }
/** Noted when the file's name cannot be read. */
export const NO_NAME = '-';

/** One name a line: a new export must not write over the name of an older file that nobody has been told about. The same name can stand twice (two folders). */
export const namesIn = (kept: string | null): string[] => (kept ?? '').split('\n').filter((n) => n !== '');

// one change at a time for each store: a change reads the list first, and two exports can overlap for a moment
const turns = new WeakMap<LeftoverNote, Promise<void>>();
/** A store that never answers holds up nothing for longer than this. */
export const NOTE_TIMEOUT_MS = 5_000;

/** `unread`: the list to go on with when it cannot be read; null leaves the store as it is. A list that is read after the limit is old by then: it is not written back, the change takes a new turn, once.
 *  (A write the store already has cannot be called back.) `refused`: the store said no to the write, so the list is as it was. */
function inTurn(note: LeftoverNote, change: (names: string[]) => string[], unread: string[] | null, refused?: () => void, again = true): Promise<void> {
  let late = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    let names: string[];
    try { names = namesIn(await note.read()); } catch { if (!unread) return; names = [...unread]; }
    if (late) { if (again) void inTurn(note, change, unread, refused, false); return; }
    const now = change(names);
    try { await (now.length === 0 ? note.clear() : note.write(now.join('\n'))); } catch (e) { refused?.(); throw e; }
  };
  const next = (turns.get(note) ?? Promise.resolve())
    .then(() => Promise.race([work(), new Promise<void>((r) => { timer = setTimeout(() => { late = true; r(); }, NOTE_TIMEOUT_MS); })]))
    .catch(() => {})
    .finally(() => { clearTimeout(timer); });
  turns.set(note, next);
  return next;
}

const without = (names: string[], gone: readonly string[]): string[] => {
  for (const g of gone) { const at = names.indexOf(g); if (at >= 0) names.splice(at, 1); }
  return names;
};

/** What one export has in the note. `gone()`: its file is whole or removed, so its name goes. */
export interface Noted { readonly added: Promise<void>; gone(): Promise<void> }
/** Never rejects: an export goes on without its note. A list that cannot be read counts as empty when the name is added, so that at least the new name is kept.
 *  Both changes look at the state at the moment they are made, because each can come late: a file that is whole by then is not named, and a name that never went in takes no other file's name out
 *  (two files without a readable name look the same). */
export function noteLeftover(note: LeftoverNote, name: string): Noted {
  let over = false;
  let listed = false;
  const added = inTurn(note, (names) => { if (over) return names; listed = true; return [...names, name]; }, [], () => { listed = false; });
  return {
    added,
    gone: () => { if (over) return Promise.resolve(); over = true; return inTurn(note, (names) => (listed ? without(names, [name]) : names), null); },
  };
}

/** Takes each name out once. A list that cannot be read stays as it is. */
export const removeLeftovers = (note: LeftoverNote, gone: readonly string[]): Promise<void> => inTurn(note, (names) => without(names, gone), null);
