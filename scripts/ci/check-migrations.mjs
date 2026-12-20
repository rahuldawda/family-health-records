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
