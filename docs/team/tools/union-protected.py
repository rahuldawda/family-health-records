#!/usr/bin/env python3
"""Resolve a git conflict in a line list by keeping both sides (ours first, then theirs' new lines), no duplicates.
Usage: union-protected.py <file-or-dir>... (a directory stands for every *.txt in it). New stories write their own file in
.claude/protected-tests.d/, so only the frozen .claude/protected-tests.txt (or an old branch) should still conflict."""
import glob
import os
import sys


def resolve(p):
    out, ours, theirs, state = [], [], [], None
    for line in open(p).read().split('\n'):
        if line.startswith('<<<<<<< '):
            state, ours, theirs = 'ours', [], []
            continue
        if line.startswith('=======') and state == 'ours':
            state = 'theirs'
            continue
        if line.startswith('>>>>>>> ') and state == 'theirs':
            seen = set(l for l in ours if l.strip())
            out.extend(ours)
            out.extend(l for l in theirs if not (l.strip() and l in seen))
            state = None
            continue
        (ours if state == 'ours' else theirs if state == 'theirs' else out).append(line)
    assert state is None, f'{p}: unterminated conflict'
    open(p, 'w').write('\n'.join(out))
    entries = [l for l in out if l.strip() and not l.startswith('#')]
    dups = {l for l in entries if entries.count(l) > 1}
    print(f'{p}: resolved; {len(entries)} entries; duplicates: {sorted(dups) or "none"}')


paths = []
for arg in sys.argv[1:]:
    paths += sorted(glob.glob(os.path.join(arg, '*.txt'))) if os.path.isdir(arg) else [arg]
for p in paths:
    resolve(p)
