// The owner's check of the GitHub settings (settings-check.yml; docs/OWNER_RELEASE_SETUP.md, group 6). It says "set", "missing", "wrong format" or "wrong place" for each name.
// It never gets a value: the workflow turns each one into a word (`CHECK_<NAME>` = set | missing | format) before the job's environment exists, because a public repository's logs are public.
// Usage: node scripts/ci/settings-check.mjs repository|ops|production
import { appendFileSync } from 'node:fs';

/** Repository variable -> how it must look. */
export const VARIABLES = {
  SUPABASE_URL: 'https://<project>.supabase.co, without a slash at the end',
  SUPABASE_PUBLISHABLE_KEY: 'the key that starts with sb_publishable_',
  SUPABASE_PROJECT_REF: 'the project part of SUPABASE_URL',
  WEB_ORIGIN: 'https://fhr-web.pages.dev, without a slash at the end',
  GOOGLE_WEB_CLIENT_ID: 'ends in .apps.googleusercontent.com',
  PAGES_PROJECT_NAME: 'fhr-web',
  CLOUDFLARE_ACCOUNT_ID: 'the Account ID alone, without spaces or an address',
  B2_S3_ENDPOINT: 'https://s3.<region>.backblazeb2.com, a European region, without a slash at the end',
  B2_REGION: 'the region part of B2_S3_ENDPOINT, such as eu-central-003',
  B2_BACKUP_BUCKET: 'the bucket fhr-db-backups-..., set by the Backblaze helper (group 2)',
  B2_DOCS_BUCKET: 'the bucket fhr-documents-overflow-..., set by the Backblaze helper (group 2)',
  BACKUP_AGE_RECIPIENTS: 'the public line that starts with age1, never the one with SECRET in it',
  VITE_STORAGE_ORIGINS: 'https://<account id>.r2.cloudflarestorage.com, one space, then the same text as B2_S3_ENDPOINT',
};
/** Secret -> the one place it belongs. */
export const SECRETS = Object.fromEntries(Object.entries({
  repository: ['PRIVACY_CONTACT_NAME', 'PRIVACY_CONTACT_EMAIL'],
  ops: ['JOB_SECRET', 'SUPABASE_DB_POOLER_URL', 'B2_BACKUP_KEY_ID', 'B2_BACKUP_APPLICATION_KEY', 'B2_USAGE_KEY_ID', 'B2_USAGE_APPLICATION_KEY'],
  production: ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_DB_PASSWORD', 'CLOUDFLARE_API_TOKEN'],
}).flatMap(([place, names]) => names.map((name) => [name, place])));
/** The signing secrets: only release.yml may name them in a workflow (STORY-089 AC2), so `gh secret list --env production` shows those. */
export const SIGNING = ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
/** Not needed yet (group 7). */
export const LATER = ['ANDROID_APP_LINK_CERT_SHA256'];
/** Must stay unset (group 6 step 6): an R2 read key could download every report. */
export const UNSET = { R2_ACCOUNT_ID: 'variable', R2_BUCKET: 'variable', R2_PUBLIC_BASE_URL: 'variable', R2_USAGE_ACCESS_KEY_ID: 'secret', R2_USAGE_SECRET_ACCESS_KEY: 'secret' };
const ALL = [...Object.keys(VARIABLES), ...Object.keys(SECRETS), ...LATER, ...Object.keys(UNSET)];
export const SCOPES = ['repository', 'ops', 'production'];

const LEAKED = ' If a secret key was ever in it, it may have been shown in a log: make a new one.';

/** The rows of one place: { name, kind, state, bad, hint }. `missing`: every name that the first job did not find, and `NAME:format` for one in a wrong form; undefined when that job gave no answer. */
export function rows(scope, env, missing) {
  const word = (name) => { const w = env[`CHECK_${name}`]; return w === 'set' || w === 'missing' || w === 'format' ? w : 'not checked'; };
  const row = (name, kind, state, bad, hint = '') => ({ name, kind, state, bad, hint });
  const wanted = (name, kind, hint) => {
    const w = word(name);
    return w === 'set' ? row(name, kind, 'set', false) : w === 'format' ? row(name, kind, 'wrong format', true, `It should be: ${hint}.${LEAKED}`) : row(name, kind, w, true);
  };
  const secrets = Object.entries(SECRETS).filter(([, place]) => place === scope).map(([name]) => wanted(name, 'secret', ''));
  if (scope !== 'repository') {
    if (!missing) return [...secrets, row('the answer of the first job', 'job', 'not known', true, 'Look at the job "repository" first.')];
    // found here but not by the first job: it stands in this environment
    const inside = (name) => missing.includes(name) && word(name) !== 'missing';
    const misplaced = (name, kind, place) => row(name, kind, word(name) === 'not checked' ? 'not checked' : 'wrong place', true, word(name) === 'format' ? `It is in the environment ${scope}, in a wrong form. Delete it here; it belongs in ${place}.${LEAKED}` : `It is in the environment ${scope}. Put it in ${place} and delete it here.`);
    return [
      ...secrets,
      ...Object.entries(SECRETS).filter(([name, place]) => place !== scope && inside(name)).map(([name, place]) => misplaced(name, 'secret', place === 'repository' ? 'the repository secrets' : `the environment ${place}`)),
      // not good here, but good for the first job: one of this environment replaces it
      ...[...Object.keys(VARIABLES), ...LATER].filter((name) => inside(name) || (!missing.includes(name) && !missing.includes(`${name}:format`) && word(name) === 'format')).map((name) => misplaced(name, 'variable', 'the repository variables')),
      ...Object.entries(UNSET).filter(([name]) => inside(name)).map(([name, kind]) => row(name, kind, 'must not be set', true, `Delete it from the environment ${scope} (group 6 step 6).`)),
    ];
  }
  return [
    ...Object.entries(VARIABLES).map(([name, hint]) => wanted(name, 'variable', hint)), ...secrets,
    // a job without an environment sees repository secrets only, so one that shows here is open to every job
    ...Object.entries(SECRETS).filter(([name, place]) => place !== 'repository' && word(name) !== 'missing')
      .map(([name, place]) => row(name, 'secret', word(name) === 'not checked' ? 'not checked' : 'wrong place', true, `It is a repository secret. Put it in the environment ${place} and delete it from the repository secrets.`)),
    ...LATER.map((name) => row(name, 'variable', word(name) === 'missing' ? 'not needed yet' : word(name), false)),
    ...Object.entries(UNSET).filter(([name]) => word(name) !== 'missing').map(([name, kind]) => row(name, kind, 'must not be set', true, 'Delete it (group 6 step 6).')),
  ];
}

/** What GitHub says about an environment -> rows. `policies`: the branch and tag names that may use it. */
export function protection(name, environment, policies) {
  const row = (what, good, hint) => ({ name: `${name}: ${what}`, kind: 'lock', state: good ? 'yes' : 'no', bad: !good, hint: good ? '' : hint });
  const policy = environment.deployment_branch_policy;
  const onlyMain = policy?.custom_branch_policies === true && policies.length === 1 && policies[0].name === 'main' && (policies[0].type ?? 'branch') === 'branch';
  const out = [row('only the branch main', onlyMain, 'Settings, Environments: deployment branches, Selected, main only.')];
  if (name !== 'production') return out;
  const reviewers = (environment.protection_rules ?? []).filter((r) => r.type === 'required_reviewers').flatMap((r) => r.reviewers ?? []);
  out.push(row('needs your approval', reviewers.length > 0, 'Settings, Environments, production: Required reviewers, add yourself, Save.'));
  // not in GitHub's published description of this answer, so an answer without it is not called good or bad
  if (typeof environment.can_admins_bypass === 'boolean') out.push(row('administrators cannot skip the approval', !environment.can_admins_bypass, 'Settings, Environments, production: untick "Allow administrators to bypass".'));
  else out.push({ name: `${name}: administrators cannot skip the approval`, kind: 'lock', state: 'not known', bad: false, hint: 'GitHub did not say. Look at the box yourself: it must be unticked.' });
  return out;
}

export function table(title, all) {
  return [`### ${title}`, '', '| Name | Kind | Result | What to do |', '| --- | --- | --- | --- |', ...all.map((r) => `| ${r.name} | ${r.kind} | ${r.bad ? '❌' : '✅'} ${r.state} | ${r.hint} |`), ''].join('\n');
}

async function locks(env, get = fetch) {
  const all = [];
  for (const name of ['production', 'ops']) {
    const read = async (path) => {
      const res = await get(`${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/environments/${name}${path}`, { headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    };
    try {
      const environment = await read('');
      const policies = environment.deployment_branch_policy?.custom_branch_policies ? (await read('/deployment-branch-policies?per_page=100')).branch_policies : [];
      all.push(...protection(name, environment, policies));
    } catch (e) {
      all.push({ name: `${name}: its rules`, kind: 'lock', state: 'could not be read', bad: true, hint: `GitHub answered ${/^\d{3}$/.test(e.message) ? e.message : 'nothing usable'}. Run this again, or tell the team lead.` });
    }
  }
  return all;
}

if (import.meta.main) {
  const scope = process.argv[2];
  if (!SCOPES.includes(scope)) { console.error(`usage: settings-check.mjs ${SCOPES.join('|')}`); process.exit(2); }
  const all = [...rows(scope, process.env, process.env.REPOSITORY_MISSING?.startsWith('names:') ? process.env.REPOSITORY_MISSING.slice(6).split(' ').filter(Boolean) : undefined), ...(scope === 'repository' ? await locks(process.env) : [])];
  const note = scope === 'production' ? `\nNot checked here: ${SIGNING.join(', ')}. See them with "gh secret list --env production".\n` : '';
  const text = table(scope === 'repository' ? 'The repository, and the locks of the environments' : `The environment ${scope}`, all) + note;
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  if (scope === 'repository' && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `missing=names:${ALL.flatMap((name) => ({ missing: [name], format: [`${name}:format`] })[process.env[`CHECK_${name}`]] ?? []).join(' ')}\n`);
  const bad = all.filter((r) => r.bad);
  if (bad.length) { console.error(`::error title=Settings still to do (${scope})::${bad.map((r) => `${r.name}: ${r.state}`).join('; ')}`); process.exit(1); }
}
