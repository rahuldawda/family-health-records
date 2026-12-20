// The shipped consent texts (docs/compliance/consent-texts/<version>.md) as entries: `## <catalogue key>` then one line. The screens must show
// every entry, in file order, with {{name}} filled in (STORY-092 FS-4: parental-2ce4c48d; STORY-064 FS-6: managed-985a8bdb). Identical copy in apps/mobile/test/helpers.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface Entry { key: string; text: string }
export function consentEntries(version: string, name: string): Entry[] {
  const file = resolve(import.meta.dirname, '../../../../docs/compliance/consent-texts', `${version}.md`);
  const out: Entry[] = [];
  let key = '';
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.startsWith('## ')) key = line.slice(3).trim();
    else if (key && line.trim()) { out.push({ key, text: line.trim().replaceAll('{{name}}', name) }); key = ''; }
  }
  return out;
}
