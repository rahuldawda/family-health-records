// Stale-revert guard (docs/CI.md, "Stale-revert guard"). A branch built from a stale checkout, or a bad merge resolution, can silently put back an old
// version of a file, or delete a file, that main already moved on (PR for S5-B9: 45 files reverted by a checkout behind 92a1ffb). Nothing in a diff view shows it.
//
// Rule. For every file whose content at HEAD differs from origin/main (or which is missing at HEAD but exists on main):
//   - find the newest commit on origin/main that touched it (`lastMain`);
//   - if `lastMain` is an ancestor of HEAD, the branch has already merged main's latest version of that file, so a difference now was put there by the branch;
//   - it is intended only if one of the PR's own non-merge commits (reachable from HEAD, not from origin/main) touched the file.
//   Otherwise the file is reported. A file whose `lastMain` is not an ancestor of HEAD is just behind main (a newer main edit not merged yet): never reported.
// This covers a deleted file and a file reset to an older version with one rule. A second rule catches the commit that does it by itself (PR for S5-B9, commit 92a1ffb:
// a commit made from a stale working tree takes 45 files back, and the commit "touches" them, so rule 1 sees an intention): an own non-merge commit
// whose parent still held main's newest version of a file and which deletes it, or sets it to a version main had before, does that for MAX_BACKWARD (5) or more files.
// A file that a later commit of the branch restores is not counted (only the net result at HEAD matters). A commit that really means it carries the words `allow-revert` in its message (a feature removal, a deliberate rollback). Usage: node scripts/ci/check-stale-revert.mjs [--base origin/main] [--head HEAD]
// Exit 0 ok, 1 offenders (names printed, never content), 2 usage or git error.
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
let base = 'origin/main';
let head = 'HEAD';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--base' && args[i + 1]) base = args[++i];
  else if (args[i] === '--head' && args[i + 1]) head = args[++i];
  else { console.error('usage: node scripts/ci/check-stale-revert.mjs [--base origin/main] [--head HEAD]'); process.exit(2); }
}

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 }).replace(/\n$/, '');
const ok = (...a) => { try { execFileSync('git', a, { stdio: 'ignore' }); return true; } catch { return false; } };

try {
  git('rev-parse', '--verify', `${base}^{commit}`);
  git('rev-parse', '--verify', `${head}^{commit}`);
  if (git('rev-parse', '--is-shallow-repository') === 'true') { console.error('stale-revert: the clone is shallow; fetch full history first'); process.exit(2); }
  const differing = git('diff', '--no-renames', '--name-only', '-z', base, head).split('\0').filter(Boolean);
  const offenders = [];
  for (const file of differing) {
    const lastMain = git('log', '-1', '--format=%H', base, '--', file);
    if (!lastMain) continue; // the file is not on main: the branch's own new file
    if (!ok('merge-base', '--is-ancestor', lastMain, head)) continue; // behind main, not a revert
    const own = git('log', '--no-merges', '--no-renames', '--format=%H', '-1', `${base}..${head}`, '--', file);
    if (own) continue; // one of the PR's own commits changed it on purpose
    const present = ok('cat-file', '-e', `${head}:${file}`);
    offenders.push({ file, what: present ? 'older version than main' : 'deleted, main has it' });
  }
  // Rule 2: one own commit moving many files backwards.
  const MAX_BACKWARD = 5;
  const own = git('log', '--no-merges', '--format=%H', `${base}..${head}`).split('\n').filter(Boolean);
  const blobOf = (rev, file) => { try { return git('rev-parse', `${rev}:${file}`); } catch { return ''; } };
  const history = new Map(); // file -> Set of blob ids the file had on main
  const mainBlobs = (file) => {
    if (!history.has(file)) {
      const set = new Set();
      for (const c of git('log', '--format=%H', base, '--', file).split('\n').filter(Boolean)) { const b = blobOf(c, file); if (b) set.add(b); }
      history.set(file, set);
    }
    return history.get(file);
  };
  const bulk = [];
  for (const c of own) {
    if (/allow-revert/i.test(git('log', '-1', '--format=%B', c))) continue;
    let parent = '';
    try { parent = git('rev-parse', `${c}^`); } catch { continue; }
    const back = [];
    for (const f of git('diff-tree', '--no-commit-id', '--no-renames', '--name-only', '-r', '-z', c).split('\0').filter(Boolean)) {
      const oldBlob = blobOf(parent, f);
      if (!oldBlob) continue; // the commit added it
      const lastMain = git('log', '-1', '--format=%H', base, '--', f);
      if (!lastMain || !ok('merge-base', '--is-ancestor', lastMain, parent) || blobOf(lastMain, f) !== oldBlob) continue; // the parent did not hold main's newest version
      const newBlob = blobOf(c, f);
      if (blobOf(head, f) === blobOf(base, f)) continue; // put back later in the branch: the net result is main's version
      if (!newBlob || mainBlobs(f).has(newBlob)) back.push(f + (newBlob ? ' (older version)' : ' (deleted)'));
    }
    if (back.length >= MAX_BACKWARD) bulk.push({ commit: c.slice(0, 7), files: back });
  }
  if (bulk.length) {
    for (const b of bulk) {
      console.error(`stale-revert: commit ${b.commit} takes ${b.files.length} file(s) back to an older state than main's newest (a stale checkout?):`);
      for (const f of b.files.slice(0, 60)) console.error(`  ${f}`);
    }
    console.error('If this is meant, put the words allow-revert in that commit message; otherwise restore the files from main.');
  }
  if (offenders.length || bulk.length) {
    if (!offenders.length) process.exit(1);
    console.error(`stale-revert: ${offenders.length} file(s) differ from ${base} although main's latest change to each is already in this branch and no commit of this branch changed them:`);
    for (const o of offenders) console.error(`  ${o.file}  (${o.what})`);
    console.error('Restore them from main (git checkout origin/main -- <file>) and commit; if a change is intended, it must be in a commit of this branch.');
    process.exit(1);
  }
  console.log(`stale-revert: ok (${differing.length} file(s) differ from ${base}; none is a revert of main)`);
} catch (e) {
  console.error(`stale-revert: git failed: ${e.message.split('\n')[0]}`);
  process.exit(2);
}
