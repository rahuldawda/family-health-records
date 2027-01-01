// The owner's helper for the backup key and the signing key (ops/setup/keys.mjs) with made-up programs: what it makes, where each value goes, that no key or
// password is ever shown or put on a command line, and that a key that exists is never replaced. The pull request shows the run with the real programs.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const disks = vi.hoisted(() => new Map<string, number>());
// every made-up stick is a disk of its own
vi.mock('node:fs', async (load) => {
  const real = await load<typeof import('node:fs')>();
  const fake = { ...real, statSync: (p: string) => (disks.has(String(p)) ? { dev: disks.get(String(p)) } : real.statSync(p)) };
  return { ...fake, default: fake };
});
// @ts-expect-error plain JavaScript, so that it runs on the owner's computer with any Node
import { FILES, makeKeys, root } from '../setup/keys.mjs';

const BACKUP = 'five made up backup words', SIGNING = 'five made up signing words';
const SECRET = 'AGE-SECRET-KEY-1MADEUP', PUBLIC = 'age1madeup';
const SHA1 = Array(20).fill('A1').join(':'), SHA256 = Array(32).fill('B2').join(':');
type Call = { program: string; args: string[]; input?: string; env?: Record<string, string> };
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); disks.clear(); });

function world(o: { answers?: string[]; missing?: string; variables?: Record<string, string>; secrets?: string[]; ghFails?: string; badLock?: boolean; home?: string } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'fhr-keys-')); dirs.push(base);
  const home = o.home ?? join(base, 'home'), one = join(base, 'one'), two = join(base, 'two');
  for (const [i, d] of [one, two].entries()) { mkdirSync(d); disks.set(d, -1 - i); }
  mkdirSync(home, { recursive: true });
  const calls: Call[] = [], said: string[] = [], questions: { q: string; hidden: boolean }[] = [];
  const answers = (o.answers ?? [BACKUP, BACKUP, SIGNING, SIGNING, 'ONE', 'TWO']).map((a) => (a === 'ONE' ? one : a === 'TWO' ? two : a));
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
    home, run, root: (t: string) => t, say: (t: string) => { said.push(t); },
    ask: async (q: string, { hidden }: { hidden: boolean }) => { questions.push({ q, hidden }); const a = answers.shift(); if (a === undefined) throw new Error(`no answer for: ${q}`); return a; },
  };
  const set = () => calls.filter((c) => c.program === 'gh' && c.args[1] === 'set');
  return { io, calls, said, questions, set, home, folder: join(home, 'fhr-keys'), one, two, go: () => makeKeys(io) as Promise<number> };
}

describe('the owner\'s key helper', () => {
  it('makes both keys, puts them on two sticks and gives GitHub what it needs', async () => {
    const w = world();
    expect(await w.go()).toBe(2);
    for (const d of [w.folder, join(w.one, 'fhr-keys'), join(w.two, 'fhr-keys')]) expect(readdirSync(d).sort()).toEqual(Object.values(FILES as Record<string, string>).sort());
    expect(w.set().map((c) => [c.args[0], c.args[2], c.args.includes('production'), c.input])).toEqual([
      ['secret', 'ANDROID_KEYSTORE_BASE64', true, Buffer.from(`jks:${SIGNING}`).toString('base64')],
      ['secret', 'ANDROID_KEYSTORE_PASSWORD', true, SIGNING], ['secret', 'ANDROID_KEY_ALIAS', true, 'fhr'], ['secret', 'ANDROID_KEY_PASSWORD', true, SIGNING],
      ['variable', 'BACKUP_AGE_RECIPIENTS', false, PUBLIC],
    ]);
    expect(w.said.join('\n')).toContain(SHA256);
  });

  it('shows no key and no password, hides what is typed, and puts neither on a command line or in an open file', async () => {
    const w = world();
    await w.go();
    const shown = [...w.said, ...w.questions.map((q) => q.q), ...w.calls.flatMap((c) => c.args)].join('\n');
    for (const secret of [BACKUP, SIGNING, SECRET, Buffer.from(`jks:${SIGNING}`).toString('base64')]) expect(shown).not.toContain(secret);
    expect(w.questions.filter((q) => /password/i.test(q.q)).every((q) => q.hidden)).toBe(true);
    for (const d of [w.folder, join(w.one, 'fhr-keys'), join(w.two, 'fhr-keys')]) for (const f of readdirSync(d)) expect(readFileSync(join(d, f), 'utf8')).not.toContain('AGE-SECRET');
    // the backup password opens the backups, so it stays with the owner
    expect(w.set().some((c) => c.input?.includes(BACKUP))).toBe(false);
  });

  it('refuses a short password, one that differs the second time, and the same password for both keys', async () => {
    const w = world({ answers: ['short', BACKUP, 'something else entirely', BACKUP, BACKUP, BACKUP, 'pässword with an umlaut', SIGNING, SIGNING, 'ONE', 'TWO'] });
    expect(await w.go()).toBe(2);
    expect(w.said.join('\n')).toMatch(/too short[\s\S]*not the same[\s\S]*different password[\s\S]*only plain English letters/);
  });

  it('run again: keeps both keys, asks for their passwords, and can add the sticks later', async () => {
    const w = world({ answers: [BACKUP, BACKUP, SIGNING, SIGNING, 'later'] });
    expect(await w.go()).toBe(0);
    expect(w.said.join('\n')).toMatch(/Not finished: 0 of 2/);
    const before = readFileSync(join(w.folder, FILES.signing));
    const again = world({ home: w.home, answers: ['wrong password here', BACKUP, SIGNING, 'ONE', 'TWO'], variables: { BACKUP_AGE_RECIPIENTS: PUBLIC }, secrets: ['ANDROID_KEYSTORE_BASE64'] });
    expect(await again.go()).toBe(2);
    expect(again.calls.some((c) => c.args[0] === '-genkeypair' || c.args[0] === '-e')).toBe(false);
    expect(readFileSync(join(w.folder, FILES.signing))).toEqual(before);
  });

  it('takes neither this computer\'s disk nor the first stick twice, and leaves a different key on a stick alone', async () => {
    const w = world({ answers: [BACKUP, BACKUP, SIGNING, SIGNING, 'HOME', 'nowhere', 'ONE', 'ONE', 'TWO', 'later'] });
    disks.set(w.folder, 7); disks.set(w.home, 7);
    const ask = w.io.ask;
    w.io.ask = async (q, h) => { const a = await ask(q, h); return a === 'HOME' ? w.home : a; };
    mkdirSync(join(w.two, 'fhr-keys')); writeFileSync(join(w.two, 'fhr-keys', FILES.signing), 'another key');
    expect(await w.go()).toBe(1);
    expect(w.said.join('\n')).toMatch(/own disk[\s\S]*can't find[\s\S]*first stick: copied[\s\S]*first stick again[\s\S]*different fhr-release\.jks/);
    expect(readFileSync(join(w.two, 'fhr-keys', FILES.signing), 'utf8')).toBe('another key');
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
    const w = world({ answers: [BACKUP, BACKUP, SIGNING, SIGNING, 'later'] });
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
    expect(statSync(join(g.folder, FILES.signing)).size).toBeGreaterThan(0);
  });

  it('takes only a drive letter on Windows', () => {
    const real = process.platform;
    Object.defineProperty(process, 'platform', { value: 'win32' });
    try { expect(['e', 'E:', 'E:\\', 'E:\\x', '..', ''].map((t) => root(t))).toEqual(['E:\\', 'E:\\', 'E:\\', undefined, undefined, undefined]); }
    finally { Object.defineProperty(process, 'platform', { value: real }); }
  });
});
