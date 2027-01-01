// The owner's helper for the backup key and the signing key (ops/setup/keys.mjs) with made-up programs: what it makes, where each value goes, that no key or
// password is ever shown or put on a command line, and that a key that exists is never replaced. The pull request shows the run with the real programs.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, so that it runs on the owner's computer with any Node
import { FILES, makeKeys } from '../setup/keys.mjs';

const BACKUP = 'five made up backup words', SIGNING = 'five made up signing words';
const SECRET = 'AGE-SECRET-KEY-1MADEUP', PUBLIC = 'age1madeup';
const SHA1 = Array(20).fill('A1').join(':'), SHA256 = Array(32).fill('B2').join(':');
// the first answer, go on on this computer, is given in world()
const NEW = [BACKUP, BACKUP, SIGNING, SIGNING];
type Call = { program: string; args: string[]; input?: string; env?: Record<string, string> };
const ALL_SECRETS = ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

function world(o: { answers?: string[]; missing?: string; variables?: Record<string, string>; secrets?: string[]; ghFails?: string; badLock?: boolean; home?: string; drive?: boolean } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'fhr-keys-')); dirs.push(base);
  const home = o.home ?? join(base, 'home'), folder = join(home, 'fhr-keys'), downloads = join(home, 'Downloads');
  mkdirSync(downloads, { recursive: true });
  const calls: Call[] = [], said: string[] = [], questions: { q: string; hidden: boolean }[] = [];
  const answers = ['yes', ...(o.answers ?? [...NEW, 'DOWNLOADED', 'yes', BACKUP, SIGNING, 'yes'])];
  const run = (program: string, args: string[], extra: { input?: string; env?: Record<string, string> } = {}) => {
    calls.push({ program, args, ...extra });
    const ok = (out = '') => ({ ok: true, out, missing: false }), no = { ok: false, out: '', missing: false };
    if (program === o.missing) return { ...no, missing: true };
    if (program === 'gh') {
      if (args[1] === 'list') return ok((args[0] === 'variable' ? Object.keys(o.variables ?? {}) : o.secrets ?? []).join('\n'));
      if (args[1] === 'get') return ok(`${o.variables?.[args[2]!] ?? ''}\n`);
      return args[2] === o.ghFails ? no : ok();
    }
    if (program === 'age-keygen') return args[0] === '-y' ? (extra.input?.includes(SECRET) ? ok(`${PUBLIC}\n`) : no) : ok(args.length ? 'v1.4.0' : `# public key: ${PUBLIC}\n${SECRET}\n`);
    if (program === 'age' && args[0] === '-e') { writeFileSync(args[4]!, `locked:${extra.env!.AGE_PASSPHRASE}`); return ok(); }
    if (program === 'age' && args[0] === '-d') return !o.badLock && readFileSync(args[3]!, 'utf8') === `locked:${extra.env!.AGE_PASSPHRASE}` ? ok(`${SECRET}\n`) : no;
    if (program === 'keytool' && args[0] === '-genkeypair') { writeFileSync(args[2]!, `jks:${extra.env!.FHR_KEY_PASSWORD}`); return ok(); }
    if (program === 'keytool' && args.includes('-list')) return readFileSync(args[args.indexOf('-keystore') + 1]!, 'utf8') === `jks:${extra.env!.FHR_KEY_PASSWORD}` ? ok(`\t SHA1: ${SHA1}\n\t SHA256: ${SHA256}\n`) : no;
    return ok();
  };
  const io = {
    home, run, fromGoogle: () => o.drive ?? true, say: (t: string) => { said.push(t); }, show: () => {}, downloads: () => [join(home, 'not there'), downloads],
    ask: async (q: string, { hidden }: { hidden: boolean }) => {
      questions.push({ q, hidden });
      const a = answers.shift();
      if (a === undefined) throw new Error(`no answer for: ${q}`);
      // what the browser does: the same bytes, one of them under another name
      if (a === 'DOWNLOADED' || a === 'CUT OFF') { writeFileSync(join(downloads, FILES.backup), readFileSync(join(folder, FILES.backup))); writeFileSync(join(downloads, 'fhr-release (1).jks'), readFileSync(join(folder, FILES.signing)).subarray(a === 'CUT OFF' ? 1 : 0)); return ''; }
      return a;
    },
  };
  const set = () => calls.filter((c) => c.program === 'gh' && c.args[1] === 'set');
  return { io, calls, said, questions, set, home, folder, downloads, go: () => makeKeys(io) as Promise<boolean> };
}

describe('the owner\'s key helper', () => {
  it('makes both keys, proves the copy in Drive, gives GitHub what it needs, and deletes the keys here', async () => {
    const w = world();
    writeFileSync(join(w.downloads, 'holiday.jpg'), 'something else');
    expect(await w.go()).toBe(true);
    expect(w.set().map((c) => [c.args[0], c.args[2], c.args.includes('production'), c.input])).toEqual([
      ['secret', 'ANDROID_KEYSTORE_BASE64', true, Buffer.from(`jks:${SIGNING}`).toString('base64')],
      ['secret', 'ANDROID_KEYSTORE_PASSWORD', true, SIGNING], ['secret', 'ANDROID_KEY_ALIAS', true, 'fhr'], ['secret', 'ANDROID_KEY_PASSWORD', true, SIGNING],
      ['variable', 'BACKUP_AGE_RECIPIENTS', false, PUBLIC],
    ]);
    expect(existsSync(w.folder)).toBe(false);
    expect(readdirSync(w.downloads)).toEqual(['holiday.jpg']);
    expect(w.said.join('\n')).toContain(SHA256);
  });

  it('keeps the files when the owner says no, and shows no key or password, hides what is typed, and puts neither on a command line or in an open file', async () => {
    const w = world({ answers: [...NEW, 'DOWNLOADED', 'no', 'yes', BACKUP, SIGNING, 'no'] });
    await w.go();
    const shown = [...w.said, ...w.questions.map((q) => q.q), ...w.calls.flatMap((c) => c.args)].join('\n');
    for (const secret of [BACKUP, SIGNING, SECRET, Buffer.from(`jks:${SIGNING}`).toString('base64')]) expect(shown).not.toContain(secret);
    expect(w.questions.filter((q) => /password/i.test(q.q)).map((q) => q.hidden)).toEqual(Array(6).fill(true));
    expect(readdirSync(w.folder).sort()).toEqual(Object.values(FILES as Record<string, string>).sort());
    for (const f of readdirSync(w.folder)) expect(readFileSync(join(w.folder, f), 'utf8')).not.toContain('AGE-SECRET');
    // the backup password opens the backups, so it stays with the owner
    expect(w.set().some((c) => c.input?.includes(BACKUP))).toBe(false);
  });

  it('refuses a short or an easy password, one that differs the second time, and the same password for both keys', async () => {
    const w = world({ answers: ['short', 'aaaaaaaaaaaaaaaaaaaa', BACKUP, 'something else entirely', BACKUP, BACKUP, BACKUP, 'pässword with an umlaut', SIGNING, SIGNING, 'later'] });
    await w.go();
    expect(w.said.join('\n')).toMatch(/too short[\s\S]*too easy[\s\S]*not the same[\s\S]*different password[\s\S]*only plain English letters/);
  });

  it('locks no backup with a key that has no proven copy, and run again keeps both keys', async () => {
    const w = world({ answers: [...NEW, 'later'] });
    expect(await w.go()).toBe(false);
    expect(w.set().map((c) => c.args[2])).toEqual(ALL_SECRETS);
    expect(w.said.join('\n')).toMatch(/Not finished/);
    const before = readFileSync(join(w.folder, FILES.signing));
    writeFileSync(join(w.folder, FILES.fingerprints), 'of an older key');
    const again = world({ home: w.home, answers: ['wrong password here', BACKUP, SIGNING, '', 'CUT OFF', 'DOWNLOADED', 'yes', 'wrong password here', BACKUP, SIGNING, 'no'], secrets: ALL_SECRETS });
    expect(await again.go()).toBe(true);
    expect(again.calls.some((c) => c.args[0] === '-genkeypair' || c.args[0] === '-e')).toBe(false);
    expect(readFileSync(join(w.folder, FILES.signing))).toEqual(before);
    expect(readFileSync(join(w.folder, FILES.fingerprints), 'utf8')).toContain(SHA256);
    // the signing key in GitHub stays: a different one would make every phone refuse the next update
    expect(again.set().map((c) => c.args[2])).toEqual(['BACKUP_AGE_RECIPIENTS']);
    expect(again.said.filter((t) => t.includes("can't find an exact copy")).map((t) => [t.includes(FILES.backup), t.includes(FILES.signing)])).toEqual([[true, true], [false, true]]);
  });

  it('deletes nothing when the files did not come from Google Drive, or were only copied into Downloads', async () => {
    const w = world({ drive: false, answers: [...NEW, 'DOWNLOADED', 'yes'] });
    expect(await w.go()).toBe(false);
    expect(w.said.join('\n')).toMatch(/Not finished[\s\S]*I delete nothing/);
    expect(w.set().map((c) => c.args[2])).toEqual(ALL_SECRETS);
    expect(readdirSync(w.folder)).toHaveLength(3);
    const copy = world({ home: w.home, answers: [BACKUP, SIGNING, '', 'later'], variables: { BACKUP_AGE_RECIPIENTS: PUBLIC }, secrets: ALL_SECRETS });
    for (const f of readdirSync(w.downloads)) utimesSync(join(w.downloads, f), 1, 1);
    expect(await copy.go()).toBe(false);
    expect(copy.said.join('\n')).toMatch(/can't find an exact copy[\s\S]*GitHub uses both keys already/);
    expect(readdirSync(w.folder)).toHaveLength(3);
    // a later run that does delete takes the downloads of the earlier run along
    const last = world({ home: w.home, answers: [BACKUP, SIGNING, 'DOWNLOADED', 'yes', BACKUP, SIGNING, 'yes'], secrets: ALL_SECRETS });
    writeFileSync(join(w.downloads, 'older.age'), readFileSync(join(w.folder, FILES.backup))); utimesSync(join(w.downloads, 'older.age'), 1, 1);
    expect(await last.go()).toBe(true);
    expect([existsSync(w.folder), readdirSync(w.downloads)]).toEqual([false, []]);
  });

  it('makes nothing when the owner does not want to use this computer', async () => {
    const w = world();
    w.io.ask = async () => 'no';
    expect(await w.go()).toBe(false);
    expect([existsSync(w.folder), w.set(), w.said.join()]).toEqual([false, [], expect.stringContaining('administrators may be able to see')]);
  });

  it('does nothing when both keys are in use and were deleted here', async () => {
    const w = world({ answers: [], variables: { BACKUP_AGE_RECIPIENTS: PUBLIC }, secrets: ALL_SECRETS });
    expect(await w.go()).toBe(true);
    expect([existsSync(w.folder), w.set()]).toEqual([false, []]);
  });

  it.each([
    ['a backup key', { variables: { BACKUP_AGE_RECIPIENTS: 'age1other' } }],
    ['a signing key', { secrets: ['ANDROID_KEYSTORE_PASSWORD'] }],
  ])('makes nothing when GitHub already has %s and this computer does not', async (_, o) => {
    const w = world(o);
    await expect(w.go()).rejects.toThrow('Do not make a new one');
    expect(existsSync(w.folder)).toBe(false);
    expect(w.set()).toEqual([]);
  });

  it('stops when GitHub holds another backup key than this computer', async () => {
    const w = world({ answers: [...NEW, 'later'] });
    await w.go();
    const again = world({ home: w.home, answers: [BACKUP], variables: { BACKUP_AGE_RECIPIENTS: 'age1other' } });
    await expect(again.go()).rejects.toThrow('another backup key');
    expect(again.set()).toEqual([]);
  });

  it('stops before it makes anything when a program is missing or the folder is inside a git folder', async () => {
    const w = world({ missing: 'keytool' });
    await expect(w.go()).rejects.toThrow('keytool is not there yet');
    expect(existsSync(w.folder)).toBe(false);
    const g = world(); mkdirSync(join(g.home, '.git'));
    await expect(g.go()).rejects.toThrow('inside a git folder');
    expect(existsSync(g.folder)).toBe(false);
  });

  it('removes a backup key that does not open again, and says so when GitHub refuses a value', async () => {
    const w = world({ badLock: true });
    await expect(w.go()).rejects.toThrow('could not be opened again');
    expect(readdirSync(w.folder)).toEqual([]);
    const g = world({ ghFails: 'ANDROID_KEY_ALIAS' });
    await expect(g.go()).rejects.toThrow('GitHub did not take ANDROID_KEY_ALIAS');
    expect(existsSync(join(g.folder, FILES.signing))).toBe(true);
  });
});
