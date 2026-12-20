// Migration file names (called by check-repo-hygiene.mjs): every file in backend/supabase/migrations is `<14 digits>_<name>.sql`, and no two
// files share a version prefix (the digits before the first `_`). The Supabase CLI keys migrations by that prefix, so a clash breaks `db reset`
// or silently skips one file. This sees one branch only; the cross-branch case is in docs/CI.md ("Migration versions").
export function checkMigrations(files) {
  const errors = [];
  const byPrefix = new Map();
  for (const f of files) {
    const base = f.split('/').pop();
    const prefix = base.split('_')[0];
    if (!/^\d{14}$/.test(prefix) || !base.includes('_')) { errors.push(`migration version is not 14 digits followed by "_": ${f}`); continue; }
    byPrefix.set(prefix, [...(byPrefix.get(prefix) ?? []), f]);
  }
  for (const [prefix, list] of byPrefix) if (list.length > 1) errors.push(`migrations share the version ${prefix}: ${list.join(', ')}`);
  return errors;
}

// Order against the base branch. `supabase db push` refuses a migration whose version is lower than one already applied, and main's deploy applies
// each merge in turn: a PR whose new migration is not newer than everything on main fails the deploy after it merged (#15: S4-3's 20261220170000
// sorted before S4-1's 20261220180000). Pure part: `added` are the file names this branch adds, `baseNames` the file names on the base.
export function checkAddedAfterBase(added, baseNames) {
  const version = (f) => f.split('/').pop().split('_')[0];
  const baseVersions = baseNames.map(version).filter((v) => /^\d{14}$/.test(v)).sort();
  const newest = baseVersions[baseVersions.length - 1];
  if (!newest) return [];
  return added.filter((f) => /^\d{14}$/.test(version(f)) && version(f) <= newest)
    .map((f) => `migration ${f.split('/').pop()} is not newer than the newest on the base branch (${newest}); rename it to a later version (db push refuses an older one)`);
}

/**
 * Git part. Compares the migrations of HEAD with those of the base ref (default origin/main, FHR_BASE_REF to change): a file that HEAD has and the base
 * does not is "added". It compares trees, not history, so a depth-1 fetch of the base is enough (CI: `git fetch --depth=1 origin +main:refs/remotes/origin/main`).
 * Returns { errors, warnings }; with no base ref (not fetched, a fresh clone) it returns a warning and no error.
 */
export function checkAgainstBase(root, run) {
  const base = process.env.FHR_BASE_REF || 'origin/main';
  const dir = 'backend/supabase/migrations/';
  const git = (...a) => run('git', a, { cwd: root, encoding: 'utf8' });
  let baseNames, headNames;
  try {
    git('rev-parse', '--verify', '--quiet', `${base}^{commit}`);
    baseNames = git('ls-tree', '--name-only', base, dir).split('\n').filter(Boolean);
    headNames = git('ls-tree', '--name-only', 'HEAD', dir).split('\n').filter(Boolean);
  } catch {
    return { errors: [], warnings: [`migration order not checked: ${base} cannot be resolved (fetch it: git fetch --depth=1 origin +main:refs/remotes/origin/main)`] };
  }
  const have = new Set(baseNames.map((f) => f.split('/').pop()));
  const added = headNames.filter((f) => !have.has(f.split('/').pop()));
  return { errors: checkAddedAfterBase(added, baseNames), warnings: [] };
}
