// After a snapshot load the emulator's adb link died in 22 of 55 boots; after a cold boot in 0 of 53 (docs/CI.md, "Why the emulator boots cold").
// Every emulator boot that runs tests must therefore take the boot options from EMULATOR_BOOT_OPTIONS, and that value must boot cold and read-only
// (a cold boot without -read-only starts with whatever the job's last boot wrote, the pseudo boot's en-XA locale too).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = new URL('../../.github/workflows/', import.meta.url)
const boots = []
for (const name of readdirSync(dir)) {
  const text = readFileSync(new URL(name, dir), 'utf8')
  // one entry per step that uses the emulator action, up to the next step
  for (const step of text.split(/\n {6}- /).filter((s) => s.includes('android-emulator-runner@'))) {
    boots.push({ name, text, options: /emulator-options: (.*)/.exec(step)?.[1], script: /script: (.*)/.exec(step)?.[1] })
  }
}
// the one boot that is not a test boot: it only creates the AVD on a cache miss
const SET_UP = 'bash scripts/ci/avd-shutdown.sh'
const testBoots = boots.filter((b) => b.script !== SET_UP)

test('the workflows still have emulator boots to check', () => {
  assert.ok(testBoots.length >= 4, `found ${testBoots.length}`)
})

test('every test boot uses EMULATOR_BOOT_OPTIONS, and that value boots cold', () => {
  for (const b of testBoots) {
    assert.equal(b.options, '${{ env.EMULATOR_BOOT_OPTIONS }}', `${b.name}: ${b.script}`)
    const value = /^ {2}EMULATOR_BOOT_OPTIONS: "(.*)"$/m.exec(b.text)?.[1] ?? ''
    for (const flag of ['-no-snapshot-load', '-no-snapshot-save', '-read-only']) assert.ok(value.split(' ').includes(flag), `${b.name}: ${flag} missing`)
  }
})

test('the AVD set-up boot stops the emulator with a limit, and only a good AVD is cached', () => {
  for (const name of ['ci.yml', 'android-flows.yml']) {
    assert.equal(boots.filter((b) => b.name === name && b.script === SET_UP).length, 1, name)
    const text = readFileSync(new URL(name, dir), 'utf8')
    const steps = text.split(/\n {6}- /)
    const create = steps.find((x) => x.includes(SET_UP))
    const save = steps.find((x) => x.startsWith('name: Save the AVD snapshot cache'))
    assert.match(create, /id: avd-create\n/, name)
    assert.doesNotMatch(create, /continue-on-error/, `${name}: a failed create still fails the job`)
    const condition = /\n {8}if: (.*)/.exec(save)[1]
    assert.equal(condition, "steps.avd-cache.outputs.cache-hit != 'true' && steps.avd-create.outcome == 'success' && env.AVD_FORCED_STOP != '1'", name)
    const keys = [...text.matchAll(/key: (avd-.*)/g)].map((m) => m[1])
    assert.equal(keys.length, 2, name)
    assert.equal(new Set(keys).size, 1, name)
  }
})

// A stand-in for the emulator: a process whose command line looks like it, on a port no real one uses.
const stop = async (mode) => {
  const tmp = mkdtempSync(join(tmpdir(), 'avd-stop-'))
  const port = String(40000 + Math.floor(Math.random() * 20000))
  mkdirSync(join(tmp, '.android/avd/test.avd/hardware-qemu.ini.lock'), { recursive: true })
  const loop = `${mode === 'hung' ? "trap '' TERM; " : ''}while true; do sleep 0.2; done`
  const emulator = spawn('bash', ['-c', loop, `qemu-system-x86_64 -avd test -port ${port}`], { stdio: 'ignore' })
  const gone = new Promise((done) => emulator.on('exit', done))
  writeFileSync(join(tmp, 'adb'), `#!/usr/bin/env bash\necho "$*" > "${tmp}/adb.log"\n${mode === 'good' ? `kill ${emulator.pid}\n` : ''}`)
  chmodSync(join(tmp, 'adb'), 0o755)
  writeFileSync(join(tmp, 'env'), '')
  const child = spawn('bash', [fileURLToPath(new URL('avd-shutdown.sh', import.meta.url))], {
    env: { ...process.env, PATH: `${tmp}:${process.env.PATH}`, HOME: tmp, GITHUB_ENV: join(tmp, 'env'), EMULATOR_PORT: port, AVD_STOP_WAIT: '2' },
  })
  let out = ''
  child.stdout.on('data', (d) => (out += d))
  const code = await new Promise((done) => child.on('close', done))
  await gone
  return {
    code,
    out,
    port,
    adb: readFileSync(join(tmp, 'adb.log'), 'utf8').trim(),
    env: readFileSync(join(tmp, 'env'), 'utf8'),
    lock: existsSync(join(tmp, '.android/avd/test.avd/hardware-qemu.ini.lock')),
  }
}
const linux = { skip: process.platform !== 'linux' || spawnSync('pgrep', ['--version']).error !== undefined, timeout: 60_000 }

test('an emulator that stops on emu kill: no warning, the AVD is left to be cached', linux, async () => {
  const r = await stop('good')
  assert.equal(r.code, 0)
  assert.equal(r.adb, `-s emulator-${r.port} emu kill`)
  assert.doesNotMatch(r.out, /::warning/)
  assert.equal(r.env, '')
  assert.equal(r.lock, true)
})

test('a hung shutdown: a visible warning, the emulator is killed, its locks go and the AVD is not cached', linux, async () => {
  const r = await stop('hung')
  assert.equal(r.code, 0)
  assert.match(r.out, /::warning title=Emulator did not shut down::/)
  assert.equal(r.env, 'AVD_FORCED_STOP=1\n')
  assert.equal(r.lock, false)
})
