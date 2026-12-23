// Fake executables for the backup and restore script tests. They are bash scripts placed first on PATH.
// Needs a POSIX environment (CI ubuntu-latest, or Git Bash / WSL). Owned by qa-lead.
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { spawnSync } from 'node:child_process';

export const AGE_HEADER = 'age-encryption.org/v1';
export const PLAINTEXT_CANARY = 'SECRET_ROW_DATA'; // fake pg_dump emits it; it must never reach disk, logs or the upload in clear

const FAKES: Record<string, string> = {
  pg_dump: `#!/usr/bin/env bash
echo "pg_dump $*" >> "$FAKE_LOG"
if [ -n "$FAKE_PGDUMP_FAIL" ]; then echo "pg_dump: connection failed for $*" >&2; exit 1; fi
printf 'PGDMP-FAKE\\n'
if [ -z "$FAKE_PGDUMP_EMPTY" ]; then printf '${PLAINTEXT_CANARY}\\n'; fi
`,
  // Encrypt: header line + rot13 body (so plaintext never appears). Decrypt (-d): drop header, un-rot13.
  age: `#!/usr/bin/env bash
echo "age $*" >> "$FAKE_LOG"
decrypt=
for a in "$@"; do [ "$a" = "-d" ] && decrypt=1; done
if [ -n "$decrypt" ]; then
  if [ -n "$FAKE_AGE_DECRYPT_FAIL" ]; then exit 1; fi
  file=""; for a in "$@"; do case "$a" in -*) ;; *) file="$a";; esac; done
  if [ -n "$file" ] && [ -f "$file" ]; then tail -n +2 "$file" | tr 'A-Za-z' 'N-ZA-Mn-za-m'; else tail -n +2 | tr 'A-Za-z' 'N-ZA-Mn-za-m'; fi
  exit 0
fi
if [ "$FAKE_AGE_MODE" = "plain" ]; then cat; exit 0; fi
printf '${AGE_HEADER}\\n'
tr 'A-Za-z' 'N-ZA-Mn-za-m'
`,
  'age-keygen': `#!/usr/bin/env bash
echo "age-keygen $*" >> "$FAKE_LOG"
out=""; yflag=""; prev=""
for a in "$@"; do [ "$prev" = "-o" ] && out="$a"; [ "$a" = "-y" ] && yflag=1; prev="$a"; done
if [ -n "$yflag" ]; then echo "age1throwawaypublickey"; exit 0; fi
if [ -n "$out" ]; then printf '# public key: age1throwawaypublickey\\nAGE-SECRET-KEY-FAKETHROWAWAY\\n' > "$out"; fi
echo "Public key: age1throwawaypublickey" >&2
`,
  aws: `#!/usr/bin/env bash
echo "aws $*" >> "$FAKE_LOG"
echo "aws-env AWS_ACCESS_KEY_ID=$AWS_ACCESS_KEY_ID" >> "$FAKE_LOG"
dest=""; stdin=""
for a in "$@"; do case "$a" in s3://*) dest="$a";; esac; [ "$a" = "-" ] && stdin=1; done
if [ -n "$stdin" ] && [ -n "$dest" ]; then
  mkdir -p "$FAKE_UPLOAD_DIR"; cat > "$FAKE_UPLOAD_DIR/\${dest##*/}"
  echo "UPLOADED \${dest##*/}" >> "$FAKE_LOG"
fi
if [ -n "$FAKE_AWS_FAIL" ]; then exit 1; fi
exit 0
`,
  pg_restore: `#!/usr/bin/env bash
echo "pg_restore $*" >> "$FAKE_LOG"
data="$(cat)"
case "$data" in PGDMP-FAKE*) exit 0;; *) echo "not a dump" >&2; exit 1;; esac
`,
  // Answers by marker comments in the SQL text (see docs/testing/SLICE1_ACCEPTANCE.md).
  // With -c: the restore target. Without -c: the source session of restore-test.sh, which reads its statements from stdin and
  // stays open while pg_dump runs.
  psql: `#!/usr/bin/env bash
echo "psql $*" >> "$FAKE_LOG"
all="$*"
case " $all " in
  *" -c "*)
    case "$all" in
      *fhr:table-counts*) printf '%s' "$FAKE_RESTORED_COUNTS";;
      *fhr:migration-version*) printf '%s\\n' "$FAKE_MIGRATION_VERSION";;
    esac
    exit 0;;
esac
if [ -n "$FAKE_PSQL_SOURCE_FAIL" ]; then exit 1; fi
while IFS= read -r line; do
  echo "source-sql $line" >> "$FAKE_LOG"
  case "$line" in
    *fhr:table-counts*) printf '%s' "$FAKE_SOURCE_COUNTS";;
    *pg_export_snapshot*) echo 'snapshot:00000003-0000001B-1';;
    'commit;'*) exit 0;;
  esac
done
exit 0
`,
};

export interface Sandbox {
  root: string; bin: string; tmp: string; log: string; uploads: string;
  env: Record<string, string>;
  logText(): string;
  uploaded(): string[];
  tmpLeftovers(): string[];
}

export function makeSandbox(extraEnv: Record<string, string> = {}): Sandbox {
  const root = mkdtempSync(join(tmpdir(), 'fhr-ops-'));
  const bin = join(root, 'bin'); const tmp = join(root, 'tmp'); const uploads = join(root, 'uploads');
  mkdirSync(bin); mkdirSync(tmp); mkdirSync(uploads);
  for (const [name, body] of Object.entries(FAKES)) { writeFileSync(join(bin, name), body); chmodSync(join(bin, name), 0o755); }
  const log = join(root, 'calls.log'); writeFileSync(log, '');
  const env: Record<string, string> = {
    PATH: `${bin}${delimiter}${process.env.PATH ?? ''}`,
    TMPDIR: tmp, HOME: root,
    FAKE_LOG: log, FAKE_UPLOAD_DIR: uploads,
    ...extraEnv,
  };
  return {
    root, bin, tmp, log, uploads, env,
    logText: () => readFileSync(log, 'utf8'),
    uploaded: () => (existsSync(uploads) ? readdirSync(uploads) : []),
    tmpLeftovers: () => readdirSync(tmp),
  };
}

export function runBash(script: string, args: string[], env: Record<string, string>) {
  const r = spawnSync('bash', [script, ...args], { env, encoding: 'utf8', timeout: 30_000 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', error: r.error };
}

/** Every file under a directory, concatenated (to look for plaintext). */
export function allFileText(dir: string): string {
  let out = '';
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    out += name.isDirectory() ? allFileText(p) : readFileSync(p, 'utf8');
  }
  return out;
}
