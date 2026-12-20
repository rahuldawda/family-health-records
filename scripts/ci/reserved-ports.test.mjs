// The ports reserved from the kernel's ephemeral range (ci.yml env FHR_RESERVED_PORTS) must cover every port check-ports.sh checks,
// and every job that starts the stack must reserve them in its first step, before checkout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
const sh = readFileSync(new URL('./check-ports.sh', import.meta.url), 'utf8');
const expand = (list) => new Set(list.split(',').flatMap((r) => { const [a, b = a] = r.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); }));

test('FHR_RESERVED_PORTS covers every port in check-ports.sh', () => {
  const reserved = expand(ci.match(/^ {2}FHR_RESERVED_PORTS: "([^"]+)"/m)[1]);
  const ports = sh.match(/^PORTS=\(([^)]+)\)/m)[1].trim().split(/\s+/).map(Number);
  assert.ok(ports.length > 10);
  assert.deepEqual(ports.filter((p) => !reserved.has(p)), []);
  for (const p of [54320, 54321, 54322, 54329, 54990, 54991]) assert.ok(reserved.has(p), `${p} reserved`);
});
test('every job that runs start-supabase.sh reserves the ports before it checks out', () => {
  const jobs = ci.split(/\n {2}(?=[a-z0-9-]+:\n)/).filter((j) => j.includes('scripts/ci/start-supabase.sh --workdir'));
  assert.ok(jobs.length >= 4, `found ${jobs.length}`);
  for (const j of jobs) {
    const reserve = j.indexOf('ip_local_reserved_ports=${FHR_RESERVED_PORTS}');
    const checkout = j.indexOf('actions/checkout@');
    assert.ok(reserve > 0 && reserve < checkout, `${j.split('\n')[0]}: reservation must come before checkout`);
  }
});
