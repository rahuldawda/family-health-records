// Daily check (security OV1): have deleted documents really left Backblaze? A delete by name only hides a file there; the bucket's
// "Keep only the last version" lifecycle rule removes it about a day later. A hidden version older than 3 days means the rule is
// missing or wrong. Uses the list-only usage key. Prints one fixed word: never a name, an id, a count or an error text.
import { listAllVersions, type S3Object } from './s3.ts';

const MAX_HIDDEN_MS = 3 * 86_400_000;

export const hasStaleHidden = (objects: S3Object[], now: number): boolean =>
  // Negated on purpose (security HV1): an unknown or unreadable hiding time gives NaN and must warn. Without a delete marker the
  // upload time stands in, which can only warn too early.
  objects.some((o) => o.hidden === true && !(now - Date.parse(o.hiddenSince ?? o.lastModified) <= MAX_HIDDEN_MS));

function main(): number {
  const need = (k: string) => process.env[k] ?? '';
  if (['B2_S3_ENDPOINT', 'B2_USAGE_KEY_ID', 'B2_USAGE_APPLICATION_KEY'].some((k) => !need(k))) {
    process.stdout.write('error:config\n');
    return 1;
  }
  try {
    const objects = listAllVersions({
      endpoint: need('B2_S3_ENDPOINT'), bucket: need('B2_DOCS_BUCKET') || 'documents-overflow', accessKeyId: need('B2_USAGE_KEY_ID'),
      secretAccessKey: need('B2_USAGE_APPLICATION_KEY'), ...(process.env.B2_REGION ? { region: process.env.B2_REGION } : {}),
    });
    if (hasStaleHidden(objects, Date.now())) {
      process.stdout.write('warning:hidden_versions\n');
      return 1;
    }
    process.stdout.write('ok\n');
    return 0;
  } catch {
    process.stdout.write('error:measurement_failed\n');
    return 1;
  }
}

if (import.meta.main) process.exitCode = main();
