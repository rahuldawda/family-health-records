// Fails a production build that would ship without a value it needs, or with the made-up privacy contact of the test builds (release.yml, deploy-web.yml; docs/CI.md, "Release and web deploy").
// Usage: node scripts/ci/check-build-values.mjs web|mobile, with the build's own variables in the environment. Prints NAMES only, never a value.
/** Build variable -> where the owner sets it in GitHub. */
export const REQUIRED = {
  web: {
    VITE_SUPABASE_URL: 'variable SUPABASE_URL',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'variable SUPABASE_PUBLISHABLE_KEY',
    VITE_GOOGLE_WEB_CLIENT_ID: 'variable GOOGLE_WEB_CLIENT_ID',
    VITE_STORAGE_ORIGINS: 'variable VITE_STORAGE_ORIGINS',
    VITE_PRIVACY_CONTACT_NAME: 'secret PRIVACY_CONTACT_NAME',
    VITE_PRIVACY_CONTACT_EMAIL: 'secret PRIVACY_CONTACT_EMAIL',
    // Not build inputs: the deploy job needs them, and a run without them must fail by name, not skip (STORY-112 AC3).
    PAGES_PROJECT_NAME: 'variable PAGES_PROJECT_NAME',
    CLOUDFLARE_ACCOUNT_ID: 'variable CLOUDFLARE_ACCOUNT_ID',
  },
  mobile: {
    EXPO_PUBLIC_SUPABASE_URL: 'variable SUPABASE_URL',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'variable SUPABASE_PUBLISHABLE_KEY',
    EXPO_PUBLIC_WEB_ORIGIN: 'variable WEB_ORIGIN',
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: 'variable GOOGLE_WEB_CLIENT_ID',
    EXPO_PUBLIC_PRIVACY_CONTACT_NAME: 'secret PRIVACY_CONTACT_NAME',
    EXPO_PUBLIC_PRIVACY_CONTACT_EMAIL: 'secret PRIVACY_CONTACT_EMAIL',
  },
};

/** The missing (unset or blank) build variables, as "NAME (repository <variable|secret> X)". */
export function missingValues(target, env) {
  return Object.entries(REQUIRED[target]).filter(([name]) => !env[name]?.trim()).map(([name, from]) => `${name} (repository ${from})`);
}

// STORY-109: what the test builds carry must never ship. Domains reserved for examples and tests (RFC 2606), and names that start "Example" or "Test".
// [how the variable's name ends, what a made-up value looks like]
const MADE_UP = [
  ['_CONTACT_EMAIL', /@([^@\s]+\.)?(test|example|invalid|localhost|example\.(com|net|org))\.?$/i],
  ['_CONTACT_NAME', /^(example|test)\b/i],
];

/** The build variables that hold a made-up value, as "NAME (repository <variable|secret> X)". */
export function madeUpValues(target, env) {
  return Object.entries(REQUIRED[target]).filter(([name]) => MADE_UP.some(([end, made]) => name.endsWith(end) && made.test(env[name]?.trim() ?? ''))).map(([name, from]) => `${name} (repository ${from})`);
}

/** The contact address variables that are not `something@domain.tld` with exactly one "@", so that nobody could be reached (a typo). */
export function unusableAddresses(target, env) {
  return Object.entries(REQUIRED[target]).filter(([name]) => name.endsWith('_CONTACT_EMAIL') && !/^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(env[name]?.trim() ?? '')).map(([name, from]) => `${name} (repository ${from})`);
}

if (import.meta.main) {
  const target = process.argv[2];
  if (!Object.hasOwn(REQUIRED, target ?? '')) { console.error('usage: check-build-values.mjs web|mobile'); process.exit(2); }
  const missing = missingValues(target, process.env);
  if (missing.length) {
    console.error(`::error title=Build value missing::nothing was built. Set in GitHub, Settings, Secrets and variables, Actions (docs/PROD_SETUP.md step 8): ${missing.join(', ')}`);
    process.exit(1);
  }
  const unusable = unusableAddresses(target, process.env);
  if (unusable.length) {
    console.error(`::error title=Unusable build value::nothing was built. These are not an email address (docs/PROD_SETUP.md step 8): ${unusable.join(', ')}`);
    process.exit(1);
  }
  const madeUp = madeUpValues(target, process.env);
  if (madeUp.length) {
    console.error(`::error title=Made-up build value::nothing was built. These hold an example value, set the real one (docs/PROD_SETUP.md step 8): ${madeUp.join(', ')}`);
    process.exit(1);
  }
  console.log(`check-build-values: all ${Object.keys(REQUIRED[target]).length} ${target} build values are set`);
}
