// Storage routing and signed-link configuration (STORY-099 AC1, AC2, AC4; STORY-063 AC6). The one place that holds the routing threshold's default: the owner decision is
// "R2 until about 9 GB, then B2" (ADR-004 decision 3), so the number lives here and in the environment, never in routing logic. The Edge Functions (Deno, outside this
// package) read the same names from their own environment and refuse to run without them, so no second copy of the default exists.
// The provider limits are config values with the date and pages they were checked against: re-check them before relying on them (CLAUDE.md).

export interface StorageLimits {
  /** R2 free tier, 10 GB-month (ADR-004). */
  r2FreeBytes: number;
  /** B2 free tier, 10 GB, shared by documents-overflow and db-backups (ADR-004 decision 4). */
  b2FreeBytes: number;
  /** The day the limits were last checked against the pages below. */
  verifiedOn: string;
  sourceUrls: string[];
}

export interface StorageConfig {
  /** New uploads go to R2 while R2 bytes in use plus the new file stay at or under this. */
  r2RoutingThresholdBytes: number;
  /** Life of every presigned link, 1 to 300 seconds. */
  signedUrlTtlSeconds: number;
  limits: StorageLimits;
}

export type StorageProvider = 'r2' | 'b2';

const LIMITS: StorageLimits = {
  r2FreeBytes: 10_000_000_000,
  b2FreeBytes: 10_000_000_000,
  verifiedOn: '2026-12-19',
  sourceUrls: ['https://developers.cloudflare.com/r2/pricing/', 'https://www.backblaze.com/cloud-storage/pricing'],
};
const DEFAULT_THRESHOLD_BYTES = 9_000_000_000;
const DEFAULT_TTL_SECONDS = 300;
const MAX_TTL_SECONDS = 300;

const DIGITS = /^[0-9]+$/;

/** Reads the routing threshold and the link life from an environment-like object. A bad value throws an error that names the variable; it is never replaced by a default. */
export function loadStorageConfig(env: Record<string, string | undefined>): StorageConfig {
  const limits: StorageLimits = { ...LIMITS, sourceUrls: [...LIMITS.sourceUrls] };
  let threshold = DEFAULT_THRESHOLD_BYTES;
  if (env.R2_ROUTING_THRESHOLD_BYTES !== undefined) {
    const raw = env.R2_ROUTING_THRESHOLD_BYTES;
    const n = DIGITS.test(raw) ? Number(raw) : Number.NaN;
    if (!Number.isSafeInteger(n) || n > limits.r2FreeBytes) throw new Error('R2_ROUTING_THRESHOLD_BYTES must be a whole number of bytes, at most the R2 free tier');
    threshold = n;
  }
  let ttl = DEFAULT_TTL_SECONDS;
  if (env.SIGNED_URL_TTL_SECONDS !== undefined) {
    const raw = env.SIGNED_URL_TTL_SECONDS;
    const n = DIGITS.test(raw) ? Number(raw) : Number.NaN;
    if (!Number.isSafeInteger(n) || n < 1 || n > MAX_TTL_SECONDS) throw new Error('SIGNED_URL_TTL_SECONDS must be a whole number from 1 to 300');
    ttl = n;
  }
  return { r2RoutingThresholdBytes: threshold, signedUrlTtlSeconds: ttl, limits };
}

const count = (v: number, name: string): number => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw new Error(`${name} must be a whole number of bytes, zero or more`);
  return v;
};

/** R2 while (bytes in use + incoming) is at or under the threshold, otherwise B2. A count that is negative, fractional or not a number is an error, never a silent route. */
export function chooseProvider(input: { r2BytesInUse: number; incomingBytes: number }, config: Pick<StorageConfig, 'r2RoutingThresholdBytes'>): StorageProvider {
  return count(input.r2BytesInUse, 'r2BytesInUse') + count(input.incomingBytes, 'incomingBytes') <= config.r2RoutingThresholdBytes ? 'r2' : 'b2';
}
