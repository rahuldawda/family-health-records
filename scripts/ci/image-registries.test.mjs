// The Supabase CLI pulls its images from public.ecr.aws, and from ghcr.io/supabase or Docker Hub when that refuses ("Data limit exceeded", job 163781200602). The image cache and the guard of the CI-only
// scripts must know the same three names, and nothing else. With stand-ins for docker and supabase. Run: node --test scripts/ci/image-registries.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const withBin = (scripts, run) => {
  const dir = mkdtempSync(join(tmpdir(), 'registries-'));
  try {
    for (const [name, body] of Object.entries(scripts)) { writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`); chmodSync(join(dir, name), 0o755); }
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const guard = (project, image) => withBin({ docker: `case "$1" in inspect) echo '${project}|${image}' ;; network) exit 0 ;; *) exit 9 ;; esac` }, (dir) =>
  spawnSync('bash', ['-c', '. backend/supabase/scripts/ci-only/guard.sh; echo accepted'], {
    encoding: 'utf8', cwd: root, env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, CI: 'true', GITHUB_ACTIONS: 'true' },
  }));
for (const project of ['family-health-records', 'family-health-records-l0123abcd']) {
  for (const image of ['public.ecr.aws/supabase/gotrue:v2.200.0', 'ghcr.io/supabase/gotrue:v2.200.0', 'supabase/gotrue:v2.200.0']) {
    test(`the guard accepts ${image} of ${project}`, () => {
      const r = guard(project, image);
      assert.equal(r.stdout, 'accepted\n', r.stderr);
    });
  }
}
for (const [project, image] of [
  ['family-health-records', 'ghcr.io/other/gotrue:v2.200.0'],
  ['family-health-records', 'ghcr.io/supabase/postgres:17'],
  ['family-health-records', 'ghcr.io/supabase/gotrue-other:v1'],
  ['family-health-records', 'example.test/ghcr.io/supabase/gotrue:v1'],
  ['another-project', 'ghcr.io/supabase/gotrue:v2.200.0'],
  ['family-health-records-l0123abcz', 'ghcr.io/supabase/gotrue:v2.200.0'],
]) {
  test(`the guard refuses ${image} of ${project}`, () => {
    const r = guard(project, image);
    assert.equal(r.status, 78);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /is not the local Supabase CLI stack's Auth container/);
  });
}

const seed = (images) => withBin({
  docker: `case "$1" in images) printf '%s\\n' ${images.map((i) => `'${i}'`).join(' ')} ;; save) shift 2; tar="$1"; shift; printf '%s\\n' "$@" > "$tar" ;; image) exit 0 ;; *) exit 0 ;; esac`,
  supabase: 'exit 0',
}, (dir) => {
  const tar = join(dir, 'images.tar');
  const r = spawnSync('bash', ['scripts/ci/supabase-images.sh', 'seed', tar], { encoding: 'utf8', cwd: root, env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, RUNNER_TEMP: dir, START_SUPABASE_PORT_CHECK: 'true' } });
  return { status: r.status, out: r.stdout + r.stderr, saved: existsSync(tar) ? readFileSync(tar, 'utf8').trim().split('\n').filter((i) => !i.startsWith('fhr-node:')) : [] };
});
test('the image cache saves the images from every registry of the CLI, and no other image', () => {
  const r = seed(['ghcr.io/supabase/postgres:17.12.0.012', 'public.ecr.aws/supabase/gotrue:v2.200.0', 'supabase/studio:2026.12.21', 'kong:2.8.1', 'postgrest/postgrest:v16.8', 'postgres:17', 'ghcr.io/other/tool:1', 'example.test/supabase/x:1', 'kong/other:1']);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(r.saved.sort(), ['ghcr.io/supabase/postgres:17.12.0.012', 'kong:2.8.1', 'postgrest/postgrest:v16.8', 'public.ecr.aws/supabase/gotrue:v2.200.0', 'supabase/studio:2026.12.21']);
});
test('without any image of the CLI the cache is not saved', () => {
  const r = seed(['postgres:17']);
  assert.equal(r.status, 1);
  assert.match(r.out, /::error::no supabase images found/);
  assert.deepEqual(r.saved, []);
});
