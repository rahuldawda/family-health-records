// The protected (approved acceptance) test set: the union of
//   .claude/protected-tests.txt          the original list, frozen: no new entries (they all conflicted when two branches appended)
//   .claude/protected-tests.d/*.txt      one file per story or slice, same line format, `#` comments and blank lines allowed
// A path may appear in more than one file; the set holds it once. Used by check-repo-hygiene.mjs, changes.mjs and, as a copy of the same rule,
// the PreToolUse hook (docs/CI.md, "Protected list: one file per story").
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const LIST = '.claude/protected-tests.txt';
export const DIR = '.claude/protected-tests.d';

/** Lines of one list file: trimmed, no blanks, no comments. */
export const parseList = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

/** The list files that exist under `root`, as repo-relative paths: the frozen list first, then the directory's *.txt in name order. */
export function listFiles(root = '.') {
  const files = existsSync(resolve(root, LIST)) ? [LIST] : [];
  if (existsSync(resolve(root, DIR))) {
    files.push(...readdirSync(resolve(root, DIR)).filter((n) => n.endsWith('.txt')).sort().map((n) => `${DIR}/${n}`));
  }
  return files;
}

/** The protected paths (union, each once, in first-seen order). */
export function readProtected(root = '.') {
  const seen = new Set();
  for (const f of listFiles(root)) for (const p of parseList(readFileSync(resolve(root, f), 'utf8'))) seen.add(p);
  return [...seen];
}
