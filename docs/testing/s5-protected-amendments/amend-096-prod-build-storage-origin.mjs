#!/usr/bin/env node
// Amendment to a PROTECTED e2e spec (STORY-096 AC4, S5-0b), prepared by web-qa for the team lead's fast path. Test environment scoping, no assertion changes.
// The "production build holds no crash hook" test runs `vite build` without VITE_E2E_*. A production build now requires VITE_STORAGE_ORIGINS (exact https origins), but the spec passed the ambient
// environment through: unset locally (build refused) and, in CI's web-e2e job, the MinIO http origin (refused too). The spec now sets the variable for ITS OWN build only, to a sample
// https origin (the one the production-build check of ci.yml uses). It cannot reach a deploy: the build goes to a temp folder that is deleted at the end of the test, the host is an invented
// sample ("sample-account"), and the real value is the owner's repository variable read by the deploy workflows, which this spec never touches.
//
//   node docs/testing/s5-protected-amendments/amend-096-prod-build-storage-origin.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s5-protected-amendments/amend-096-prod-build-storage-origin.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-096-error-boundary.spec.ts';
const edits = [
  {
    old: "      const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITE_E2E_') && !k.startsWith('EXPO_PUBLIC_E2E_')));",
    new: "      // the ambient VITE_STORAGE_ORIGINS (unset, or CI's http MinIO origin) is replaced for this throwaway build only: a production build needs an https origin, and this sample never leaves the temp folder\n"
      + "      const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITE_E2E_') && !k.startsWith('EXPO_PUBLIC_E2E_') && k !== 'VITE_STORAGE_ORIGINS')), VITE_STORAGE_ORIGINS: 'https://sample-account.r2.cloudflarestorage.com' };",
  },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: the old text is found exactly once (1 file)\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
