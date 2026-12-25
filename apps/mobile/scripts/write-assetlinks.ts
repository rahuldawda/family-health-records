// Writes <web output folder>/.well-known/assetlinks.json from the App Link build settings (../app-link.ts). The package id is the app config's.
// Without a fingerprint, or with the placeholder package, it writes nothing and says why. A setting that is given and unusable fails (app.config.ts throws).
// Usage: node apps/mobile/scripts/write-assetlinks.ts <web output folder> (deploy-web.yml, after the web build; ADR-013).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import config from '../app.config.ts';
import { appLinkProblem, appLinkSettings, assetLinksJson } from '../app-link.ts';

const out = process.argv[2];
if (!out) throw new Error('usage: write-assetlinks.ts <web output folder>');
const problem = appLinkProblem(process.env, config.android?.package);
if (problem) throw new Error(problem);
const settings = appLinkSettings(process.env, config.android?.package);
if (!settings) {
  const why = (process.env.ANDROID_APP_LINK_CERT_SHA256 ?? '').trim() ? 'the package id is still the placeholder, or WEB_ORIGIN is not set' : 'the repository variable ANDROID_APP_LINK_CERT_SHA256 is not set';
  console.log(`::notice title=App Link off::${why}: no assetlinks.json written, invite links open in the browser`);
}
else {
  mkdirSync(join(out, '.well-known'), { recursive: true });
  writeFileSync(join(out, '.well-known', 'assetlinks.json'), assetLinksJson(settings));
  console.log('wrote .well-known/assetlinks.json');
}
