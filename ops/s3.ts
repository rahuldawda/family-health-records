// Thin wrapper around the preinstalled `aws` CLI, for the ops CLIs that need to list or read bucket objects.
// Credentials come from the environment of the child process, never from a command line. Only node: built-ins.
// Errors are rethrown without the CLI's stderr, which could carry a request URL or key id.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface S3Config {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** B2 needs the region that appears in its endpoint; R2 uses "auto". */
  region?: string;
}

export interface S3Object { key: string; lastModified: string; size: number; hidden?: boolean }

export function regionFromEndpoint(endpoint: string): string {
  const m = /^https:\/\/s3\.([a-z0-9-]+)\.backblazeb2\.com\/?$/.exec(endpoint);
  return m?.[1] ?? 'auto';
}

function aws(c: S3Config, args: string[]): string {
  try {
    return execFileSync('aws', ['--endpoint-url', c.endpoint, ...args], {
      env: {
        PATH: process.env.PATH ?? '',
        HOME: process.env.HOME ?? tmpdir(),
        AWS_ACCESS_KEY_ID: c.accessKeyId,
        AWS_SECRET_ACCESS_KEY: c.secretAccessKey,
        AWS_DEFAULT_REGION: c.region ?? regionFromEndpoint(c.endpoint),
        // B2 and R2 reject the CRC checksums that newer AWS CLI releases add by default.
        AWS_REQUEST_CHECKSUM_CALCULATION: 'when_required',
        AWS_RESPONSE_CHECKSUM_VALIDATION: 'when_required',
        AWS_PAGER: '',
      },
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 120_000,
    });
  } catch {
    throw new Error('s3_failed');
  }
}

interface RawObject { Key: string; LastModified: string; Size: number }
const parseList = (out: string, field: string): RawObject[] => {
  if (!out.trim()) return [];
  const doc = JSON.parse(out) as Record<string, RawObject[] | null> | null;
  return (doc?.[field] ?? []) as RawObject[];
};
const toObject = (o: RawObject, hidden?: boolean): S3Object => ({ key: o.Key, lastModified: o.LastModified, size: o.Size, ...(hidden ? { hidden } : {}) });

/** Current objects only (R2, and the "newest dump" view of B2). */
export function listCurrent(c: S3Config): S3Object[] {
  return parseList(aws(c, ['s3api', 'list-objects-v2', '--bucket', c.bucket, '--output', 'json']), 'Contents').map((o) => toObject(o));
}

/** Every version, including those B2 has hidden but not yet deleted: they still count toward storage. */
export function listAllVersions(c: S3Config): S3Object[] {
  const out = aws(c, ['s3api', 'list-object-versions', '--bucket', c.bucket, '--output', 'json']);
  const doc = out.trim() ? (JSON.parse(out) as { Versions?: (RawObject & { IsLatest?: boolean })[] | null; DeleteMarkers?: unknown[] | null } | null) : null;
  const hiddenKeys = new Set(((doc?.DeleteMarkers ?? []) as { Key: string; IsLatest?: boolean }[]).filter((m) => m.IsLatest).map((m) => m.Key));
  return (doc?.Versions ?? []).map((v) => toObject(v, hiddenKeys.has(v.Key) || v.IsLatest === false));
}

/** The body of the newest stored version of one object, also when the object has been hidden since. */
export function readNewestVersion(c: S3Config, key: string): string {
  const out = aws(c, ['s3api', 'list-object-versions', '--bucket', c.bucket, '--prefix', key, '--output', 'json']);
  const doc = out.trim() ? (JSON.parse(out) as { Versions?: { Key: string; VersionId?: string; LastModified: string }[] | null }) : null;
  const newest = (doc?.Versions ?? []).filter((v) => v.Key === key && v.VersionId).sort((a, b) => b.LastModified.localeCompare(a.LastModified))[0];
  if (!newest) throw new Error('s3_failed');
  const dir = mkdtempSync(join(tmpdir(), 'fhr-marker-'));
  try {
    const file = join(dir, 'body');
    aws(c, ['s3api', 'get-object', '--bucket', c.bucket, '--key', key, '--version-id', newest.VersionId!, file]);
    return readFileSync(file, 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const totalBytes = (objects: S3Object[]): number => objects.reduce((n, o) => n + o.size, 0);
