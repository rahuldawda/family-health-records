// The offline store's file operations, done natively inside the no-backup folder (S5-B3). Pure here (no native import): the port is built over a loader of the raw module, and `fileNameIn` maps a full path the store
// builds to the bare name the native side accepts, refusing anything outside the no-backup folder.
export interface RawFiles { writeText(name: string, text: string): Promise<void>; remove(name: string): Promise<void>; list(): Promise<string[]>; exists(name: string): Promise<boolean> }
export type NoBackupFilesPort = RawFiles;

/** A bare file name: not empty, at most 255 characters, no `/`, no `\`, no NUL, not `.` or `..`. */
export function isBareName(name: unknown): name is string {
  return typeof name === 'string' && name.length > 0 && name.length <= 255 && name !== '.' && name !== '..' && !/[/\\\0]/.test(name);
}

/** `path` must be `dir` + `/` + one bare name (a `file://` prefix is accepted on either); anything else throws, with no path in the message. */
/** `p` without a `file://` prefix and without trailing slashes. A loop, not a regex: `/\/+$/` is polynomial on many slashes (CodeQL js/polynomial-redos). */
function plainPath(p: string): string {
  const s = p.startsWith('file://') ? p.slice('file://'.length) : p;
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 47) end -= 1;
  return s.slice(0, end);
}

export function fileNameIn(dir: string, path: string): string {
  const d = plainPath(dir); const p = path.startsWith('file://') ? path.slice('file://'.length) : path;
  if (!p.startsWith(`${d}/`)) throw new Error('outside_no_backup');
  const name = p.slice(d.length + 1);
  if (!isBareName(name)) throw new Error('outside_no_backup');
  return name;
}

/** True when `a` and `b` name the same folder (a `file://` prefix and trailing slashes do not matter). */
export function sameFolder(a: string, b: string): boolean {
  return plainPath(a) === plainPath(b) && plainPath(a).startsWith('/');
}

export function createNoBackupFiles(load: () => RawFiles): NoBackupFilesPort {
  let cached: RawFiles | undefined;
  const raw = (): RawFiles => (cached ??= load());
  const named = <T,>(name: string, call: (n: string) => Promise<T>): Promise<T> => (isBareName(name) ? call(name) : Promise.reject(new Error('bad_name')));
  return {
    writeText: (name, text) => named(name, (n) => raw().writeText(n, text)),
    remove: (name) => named(name, (n) => raw().remove(n)),
    exists: (name) => named(name, (n) => raw().exists(n)),
    list: () => raw().list(),
  };
}
