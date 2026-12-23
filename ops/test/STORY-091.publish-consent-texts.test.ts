// STORY-091: the owner's script that publishes consent texts to a real database (backend/supabase/scripts/publish-consent-texts.ts).
// Unit tests of the checks it runs first, against throwaway folders, plus the real repository's state and the CLI's dry run (no database).
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkAll, checkText, connectionFrom, missingSignoffs, parseKinds, parseVersions, SIGNOFF_FILE } from '../../backend/supabase/scripts/consent-texts-lib.ts';

const repo = resolve(import.meta.dirname, '../..');
const script = join(repo, 'backend/supabase/scripts/publish-consent-texts.ts');
const hash8 = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 8);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

/** A repository-shaped folder with one text per kind given in `texts` (label -> file body) and a matching catalogue. */
function fixture(texts: Record<string, string>, catalogue: object, overrideVersions?: Record<string, string>): { root: string; versions: Record<string, string> } {
  const root = mkdtempSync(join(tmpdir(), 'fhr-consent-'));
  dirs.push(root);
  mkdirSync(join(root, 'packages/core/src'), { recursive: true });
  mkdirSync(join(root, 'packages/i18n/locales/en'), { recursive: true });
  mkdirSync(join(root, 'docs/compliance/consent-texts'), { recursive: true });
  const versions: Record<string, string> = {};
  for (const [kind, body] of Object.entries(texts)) {
    versions[kind] = overrideVersions?.[kind] ?? `${kind.split('_')[0]}-${hash8(body)}`;
    writeFileSync(join(root, `docs/compliance/consent-texts/${versions[kind]}.md`), body);
  }
  writeFileSync(join(root, 'packages/core/src/consent-versions.ts'), `export const CONSENT_VERSIONS = {\n${Object.entries(versions).map(([k, v]) => `  ${k}: '${v}',`).join('\n')}\n} as const;\n`);
  writeFileSync(join(root, 'packages/i18n/locales/en/consent.json'), JSON.stringify({ consent: catalogue }));
  return { root, versions };
}
const GOOD = '## consent.a.title\nHello there\n\n## consent.a.body\nSecond line {{count}}\n';
const CAT = { a: { title: 'Hello there', body: 'Second line {{count}}' } };
const clean = () => false;

describe('STORY-091 publish-consent-texts: what must be true before a text is published', () => {
  it('STORY-091 a text whose hash, format and catalogue are right, with no placeholder, has no problems', () => {
    const { root } = fixture({ privacy_notice: GOOD }, CAT);
    expect(checkAll({ root, kinds: ['privacy_notice'], isDirty: clean })).toEqual([{ kind: 'privacy_notice', version: expect.stringMatching(/^privacy-[0-9a-f]{8}$/), problems: [] }]);
  });

  it('STORY-091 a text that still holds "[OPEN" or "owner to fill in" is blocked, and the message does not quote the text', () => {
    const body = '## consent.a.title\nWrite to [OPEN: owner to fill in: grievance contact name and email]\n';
    const problems = checkText(`privacy-${hash8(body)}`, Buffer.from(body), { 'consent.a.title': 'Write to [OPEN: owner to fill in: grievance contact name and email]' });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/1 line\(s\) still hold a placeholder/);
    expect(problems[0]).not.toMatch(/grievance/);
    expect(checkText(`privacy-${hash8('## k\nowner to fill in\n')}`, Buffer.from('## k\nowner to fill in\n'), { k: 'owner to fill in' }).join()).toMatch(/placeholder/);
  });

  it('STORY-091 a version whose hash is not the file hash is blocked (an edited file keeps its old name)', () => {
    const problems = checkText('privacy-00000000', Buffer.from(GOOD), { 'consent.a.title': 'Hello there', 'consent.a.body': 'Second line {{count}}' });
    expect(problems.join()).toMatch(/hash in the version does not match the file/);
  });

  it('STORY-091 a catalogue that differs by one character, or lacks a key, is blocked', () => {
    const v = `privacy-${hash8(GOOD)}`;
    expect(checkText(v, Buffer.from(GOOD), { 'consent.a.title': 'Hello there', 'consent.a.body': 'Second line {{count}}' })).toEqual([]);
    expect(checkText(v, Buffer.from(GOOD), { 'consent.a.title': 'Hello there!', 'consent.a.body': 'Second line {{count}}' }).join()).toMatch(/differs.*1 key\(s\): consent\.a\.title/);
    expect(checkText(v, Buffer.from(GOOD), { 'consent.a.title': 'Hello there' }).join()).toMatch(/consent\.a\.body/);
  });

  it('STORY-091 format rules: non-ASCII, CRLF, a byte order mark and a missing or doubled final newline are each blocked', () => {
    const cat = { 'consent.a.title': 'Hello there' };
    const check = (b: Buffer): string => checkText(`privacy-${createHash('sha256').update(b).digest('hex').slice(0, 8)}`, b, cat).join();
    expect(check(Buffer.from('## consent.a.title\nHello there\n'))).toBe('');
    expect(check(Buffer.from('## consent.a.title\nHello there'))).toMatch(/exactly one newline/);
    expect(check(Buffer.from('## consent.a.title\nHello there\n\n'))).toMatch(/exactly one newline/);
    expect(check(Buffer.from('## consent.a.title\r\nHello there\r\n'))).toMatch(/carriage return/);
    expect(check(Buffer.from('## consent.a.title\nHello there \u2019\n'))).toMatch(/non-ASCII/);
    expect(check(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('## consent.a.title\nHello there\n')]))).toMatch(/byte order mark/);
  });

  it('STORY-091 a kind missing from CONSENT_VERSIONS, a missing file and an uncommitted file are each blocked', () => {
    const { root } = fixture({ privacy_notice: GOOD }, CAT);
    expect(checkAll({ root, kinds: ['parental'], isDirty: clean })[0]!.problems.join()).toMatch(/no parental/);
    expect(checkAll({ root, kinds: ['privacy_notice'], isDirty: () => true })[0]!.problems.join()).toMatch(/uncommitted/);
    const missing = fixture({ privacy_notice: GOOD }, CAT, { privacy_notice: 'privacy-abcdef01' });
    expect(checkAll({ root: missing.root, kinds: ['privacy_notice'], isDirty: clean })[0]!.problems.join()).toMatch(/hash in the version does not match/);
    rmSync(join(missing.root, 'docs/compliance/consent-texts/privacy-abcdef01.md'));
    expect(checkAll({ root: missing.root, kinds: ['privacy_notice'], isDirty: clean })[0]!.problems.join()).toMatch(/does not exist/);
  });

  it('STORY-091 --kinds: default is the three join texts, "all" is five, unknown or repeated kinds are refused', () => {
    expect(parseKinds(undefined)).toEqual(['privacy_notice', 'family_visibility', 'disclaimer']);
    expect(parseKinds('all')).toHaveLength(5);
    expect(parseKinds('parental, managed_adult')).toEqual(['parental', 'managed_adult']);
    expect(() => parseKinds('privacy_notice,bogus')).toThrow(/unknown kind/);
    expect(() => parseKinds('parental,parental')).toThrow(/distinct/);
    expect(parseVersions("export const X = {\n  privacy_notice: 'privacy-bdd19ab8',\n  disclaimer: 'disclaimer-ca2e694a',\n}")).toEqual({ privacy_notice: 'privacy-bdd19ab8', disclaimer: 'disclaimer-ca2e694a' });
  });

  it('STORY-091 connection: a real host needs verified TLS, a local one does not, and no error repeats the URL or password', () => {
    const none = () => '';
    expect(() => connectionFrom({}, none)).toThrow(/not set/);
    expect(() => connectionFrom({ SUPABASE_DB_URL: 'mysql://x' }, none)).toThrow(/not a postgres URL/);
    let err = '';
    try { connectionFrom({ SUPABASE_DB_URL: 'postgresql://postgres:pw1234@db.example.supabase.co:5432/postgres' }, none); } catch (e) { err = (e as Error).message; }
    expect(err).toMatch(/verified TLS/);
    expect(err).not.toMatch(/pw1234|example\.supabase/);
    expect(connectionFrom({ SUPABASE_DB_URL: 'postgresql://postgres:pw1234@db.example.supabase.co:5432/postgres?sslmode=verify-full' }, none)).toMatchObject({ host: 'db.example.supabase.co', ssl: { rejectUnauthorized: true } });
    expect(connectionFrom({ SUPABASE_DB_URL: 'postgresql://a:b@db.example.supabase.co/postgres', SUPABASE_DB_CA_FILE: '/x/ca.pem' }, () => 'PEM').ssl).toEqual({ rejectUnauthorized: true, ca: 'PEM' });
    expect(() => connectionFrom({ SUPABASE_DB_URL: 'postgresql://a:b@db.example.supabase.co/postgres', SUPABASE_DB_CA_FILE: '/x' }, () => { throw new Error('enoent'); })).toThrow(/could not be read/);
    expect(connectionFrom({ SUPABASE_DB_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' }, none).ssl).toBeUndefined();
  });
});

describe('STORY-091 publish-consent-texts: this repository', () => {
  const run = (...args: string[]) => spawnSync('node', [script, ...args], { cwd: repo, encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
  const dirty = (): boolean => execFileSync('git', ['status', '--porcelain', '--', 'docs/compliance/consent-texts', 'packages/core/src/consent-versions.ts', 'packages/i18n/locales/en'], { cwd: repo, encoding: 'utf8' }).trim() !== '';

  it('STORY-091 the shipped family-visibility and disclaimer texts pass every check; the privacy text stays blocked until the owner fills in the placeholders', () => {
    const checks = checkAll({ root: repo, kinds: ['privacy_notice', 'family_visibility', 'disclaimer'], isDirty: () => false });
    const by = Object.fromEntries(checks.map((c) => [c.kind, c.problems]));
    expect(by.family_visibility).toEqual([]);
    expect(by.disclaimer).toEqual([]);
    // Flip this expectation (to []) in the PR that fills in the owner's details. Until then the block is the intended outcome.
    const privacy = readFileSync(join(repo, `docs/compliance/consent-texts/${checks[0]!.version}.md`), 'utf8');
    expect((by.privacy_notice ?? []).length > 0).toBe(/\[OPEN|owner to fill in/i.test(privacy));
  });

  it('STORY-091 CLI dry run with no database: exits 1 and writes nothing while a chosen text is blocked, exits 0 for the clean ones', () => {
    const blocked = run();
    const ok = run('--kinds', 'family_visibility,disclaimer');
    expect(ok.stdout).toMatch(/ok\s+family_visibility family-2f7d3c75/);
    expect(ok.stdout).toMatch(/ok\s+disclaimer disclaimer-ca2e694a/);
    if (dirty()) return; // a working copy with unstaged text changes is refused by design (the next test)
    expect(ok.status).toBe(0);
    expect(ok.stdout).toMatch(/dry run: files are ready; the database was not checked/);
    if (/BLOCKED\s+privacy_notice/.test(blocked.stdout)) {
      expect(blocked.status).toBe(1);
      expect(blocked.stderr).toMatch(/cannot be published\. Nothing was written\./);
    }
  });

  it('STORY-091 CLI: --apply without a database, a bad option, and a real host without verified TLS are refused, and the password never appears', () => {
    expect(run('--apply', '--kinds', 'family_visibility').status).not.toBe(0);
    const bogus = run('--kinds', 'bogus');
    expect(bogus.status).toBe(2);
    const tls = spawnSync('node', [script, '--kinds', 'family_visibility,disclaimer'], { cwd: repo, encoding: 'utf8', env: { PATH: process.env.PATH ?? '', SUPABASE_DB_URL: 'postgresql://postgres:pw1234@db.example.supabase.co:5432/postgres' } });
    if (dirty()) return;
    expect(tls.status).toBe(2);
    expect(tls.stdout + tls.stderr).not.toMatch(/pw1234|example\.supabase/);
    expect(tls.stderr).toMatch(/verified TLS/);
  });
});

describe('STORY-091 publish-consent-texts: compliance sign-off (no sign-off, no publication)', () => {
  const checks = [{ kind: 'privacy_notice' as const, version: 'privacy-0123abcd', problems: [] }];
  const line = 'signed-off privacy-0123abcd compliance-reviewer 2026-12-23';

  it('STORY-091 only a whole line naming the exact version counts as a sign-off', () => {
    expect(missingSignoffs(checks, `# comment\n${line}\n`)).toEqual([]);
    expect(missingSignoffs(checks, `${line}\r\n`)).toEqual([]);
    for (const text of [
      null,
      '',
      `# ${line}\n`,
      `not ${line}\n`,
      `${line} but not yet\n`,
      'signed-off privacy-0123abc compliance-reviewer 2026-12-23\n',
      'signed-off privacy-0123abcde compliance-reviewer 2026-12-23\n',
      'signed-off family-0123abcd compliance-reviewer 2026-12-23\n',
      'signed-off privacy-0123abcd team-lead 2026-12-23\n',
      'signed-off privacy-0123abcd compliance-reviewer\n',
    ]) expect(missingSignoffs(checks, text), String(text)).toEqual([{ kind: 'privacy_notice', version: 'privacy-0123abcd' }]);
  });

  /** A git repository holding a copy of the real script and one clean privacy text, all committed. */
  function scriptRepo() {
    const { root, versions } = fixture({ privacy_notice: GOOD }, CAT);
    mkdirSync(join(root, 'backend/supabase/scripts'), { recursive: true });
    for (const f of ['publish-consent-texts.ts', 'consent-texts-lib.ts']) copyFileSync(join(repo, 'backend/supabase/scripts', f), join(root, 'backend/supabase/scripts', f));
    writeFileSync(join(root, 'package.json'), '{ "type": "module" }\n');
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: root, stdio: 'pipe' });
    const commit = () => { git('add', '.'); git('commit', '-q', '-m', 'x'); };
    const onMain = () => git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('init', '-q');
    commit();
    const run = (...args: string[]) => spawnSync('node', [join(root, 'backend/supabase/scripts/publish-consent-texts.ts'), '--kinds', 'privacy_notice', ...args], { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
    const sign = (note = '') => {
      mkdirSync(join(root, 'docs/compliance'), { recursive: true });
      writeFileSync(join(root, SIGNOFF_FILE), `${note}signed-off ${versions.privacy_notice} compliance-reviewer 2026-12-23\n`);
    };
    return { version: versions.privacy_notice!, run, sign, commit, onMain };
  }

  it('STORY-091 CLI: the dry run names the missing sign-off and --apply refuses, until the sign-off line is committed', () => {
    const r = scriptRepo();
    const missing = new RegExp(`NO SIGN-OFF\\s+privacy_notice ${r.version}`);
    const dry = r.run();
    expect(dry.status).toBe(0);
    expect(dry.stdout).toMatch(missing);
    expect(dry.stdout).toContain(`signed-off ${r.version} compliance-reviewer`);
    const refused = r.run('--apply');
    expect(refused.status).toBe(1);
    expect(refused.stdout).toMatch(missing);
    expect(refused.stderr).toMatch(/no committed compliance sign-off.*Nothing was written\./);

    r.sign(); // written but not committed: still refused
    expect(r.run('--apply').status).toBe(1);

    r.commit();
    r.onMain();
    const signedDry = r.run();
    expect(signedDry.stdout).not.toMatch(/NO SIGN-OFF/);
    const past = r.run('--apply'); // past the guard: it now stops only because there is no database
    expect(past.status).toBe(2);
    expect(past.stderr).toMatch(/SUPABASE_DB_URL is not set/);
  });

  it('STORY-091 CLI: --apply refuses a signed, committed state that is not in origin/main', () => {
    const r = scriptRepo();
    r.sign();
    r.commit();
    const noRef = r.run('--apply'); // no origin/main at all: cannot tell, so refused
    expect(noRef.status).toBe(1);
    expect(noRef.stderr).toMatch(/not in origin\/main.*Nothing was written\./);
    r.onMain();
    expect(r.run('--apply').status).toBe(2); // past the guard: no database
    r.sign('# one more commit, not yet merged\n');
    r.commit();
    const ahead = r.run('--apply');
    expect(ahead.status).toBe(1);
    expect(ahead.stderr).toMatch(/not in origin\/main/);
    expect(r.run().status).toBe(0); // a dry run is not refused
  });
});
