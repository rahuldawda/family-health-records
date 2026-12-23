// After a snapshot load the emulator's adb link died in 22 of 55 boots; after a cold boot in 0 of 53 (docs/CI.md, "Why the emulator boots cold").
// Every emulator boot that runs tests must therefore take the boot options from EMULATOR_BOOT_OPTIONS, and that value must boot cold and read-only
// (a cold boot without -read-only starts with whatever the job's last boot wrote, the pseudo boot's en-XA locale too).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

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
const testBoots = boots.filter((b) => !b.script?.startsWith('echo '))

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
