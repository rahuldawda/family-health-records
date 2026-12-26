// check-saved-export.sh (STORY-087 AC3, AC10) with stand-ins for adb and unzip. The stand-in unzip waits after every line, so a reader that leaves at the first match always cuts it off:
// that made the script say "no corrections.json" about an archive that had it (nightly 51862676138, job 160347620194).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const SCRIPT = resolve(import.meta.dirname, 'check-saved-export.sh');
const NAMES = ['account.json', 'documents.json', 'corrections.json', 'missing.json', 'README.txt', 'documents/a.pdf', 'documents/b.pdf'];
const README = ['Your data', '- corrections.json: every correction of your results, newest first.', '- missing.json: files that could not be read.', 'End.'];

function run({ names = NAMES, readme = README, corrections = '[]' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'saved-export-'));
  try {
    const slow = (lines) => lines.map((l) => `printf '%s\\n' '${l}'; sleep 0.05`).join('\n');
    const tool = (name, body) => { const f = join(dir, name); writeFileSync(f, `#!/bin/sh\n${body}\n`); chmodSync(f, 0o755); };
    tool('adb', `case "$1 $2" in
  "pull "*) printf 'made-up' > "$3"; exit 0 ;;
  "shell find "*) echo /sdcard/Download/fhr-export-1/family-health-records-mine-2026-12-26.zip ;;
esac`);
    tool('unzip', `case "$1 $3" in
  "-tqq "*) exit 0 ;;
  "-Z1 "*) ${slow(names)} ;;
  "-p README.txt") ${slow(readme)} ;;
  "-p corrections.json") printf '%s' '${corrections}' ;;
esac`);
    writeFileSync(join(dir, 'expected.json'), '[]');
    const r = spawnSync('bash', [SCRIPT, join(dir, 'expected.json')], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` } });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('STORY-087 saved export: a complete archive passes, also when unzip is still writing after the match', () => {
  const r = run();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /STORY-087 AC3: saved /);
});

test('STORY-087 saved export: an archive without corrections.json fails', () => {
  const r = run({ names: NAMES.filter((n) => n !== 'corrections.json') });
  assert.equal(r.status, 1);
  assert.match(r.out, /the archive has no corrections\.json/);
});

test('STORY-087 saved export: a name that only contains corrections.json does not count', () => {
  const r = run({ names: NAMES.map((n) => (n === 'corrections.json' ? 'old-corrections.json' : n)) });
  assert.equal(r.status, 1);
  assert.match(r.out, /the archive has no corrections\.json/);
});

test('STORY-087 saved export: an archive without a README fails', () => {
  const r = run({ names: NAMES.filter((n) => n !== 'README.txt') });
  assert.equal(r.status, 1);
  assert.match(r.out, /the archive has no README/);
});

test('STORY-087 saved export: a README that does not explain corrections.json fails', () => {
  const r = run({ readme: README.filter((l) => !l.includes('corrections.json')) });
  assert.equal(r.status, 1);
  assert.match(r.out, /README\.txt does not explain corrections\.json/);
});

test('STORY-087 saved export: corrections that are not the expected ones fail', () => {
  assert.notEqual(run({ corrections: '[{"code":"X"}]' }).status, 0);
});
