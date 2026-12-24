// Writes <web output folder>/.well-known/assetlinks.json from the App Link build settings (../app-link.ts). Without them it writes nothing.
// Usage: node apps/mobile/scripts/write-assetlinks.ts <web output folder>. Not wired into any workflow yet: the release does that (ADR-013).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import config from '../app.config.ts';
import { appLinkSettings, assetLinksJson } from '../app-link.ts';

const out = process.argv[2];
if (!out) throw new Error('usage: write-assetlinks.ts <web output folder>');
const settings = appLinkSettings(process.env, config.android?.package);
if (!settings) console.log('App Link settings are absent or incomplete: no assetlinks.json written');
else {
  mkdirSync(join(out, '.well-known'), { recursive: true });
  writeFileSync(join(out, '.well-known', 'assetlinks.json'), assetLinksJson(settings));
  console.log('wrote .well-known/assetlinks.json');
}
