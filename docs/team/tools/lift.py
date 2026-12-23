#!/usr/bin/env python3
"""Lift (remove) lines from the protected-tests lists. Usage: lift.py <names-file> <list-file-or-dir>...
A directory (for example .claude/protected-tests.d) stands for every *.txt in it; a file left with no entries (only comments or blanks) is deleted."""
import glob
import os
import sys

names = [l.strip() for l in open(sys.argv[1]) if l.strip()]
paths = []
for arg in sys.argv[2:]:
    paths += sorted(glob.glob(os.path.join(arg, '*.txt'))) if os.path.isdir(arg) else [arg]
for path in paths:
    lines = open(path).read().split('\n')
    out = [l for l in lines if l.strip() not in names]
    removed = len(lines) - len(out)
    if removed and os.path.dirname(os.path.abspath(path)).endswith('protected-tests.d') \
            and not any(l.strip() and not l.startswith('#') for l in out):
        os.remove(path)
        print(f"{path}: removed {removed}, no entries left, file deleted")
        continue
    open(path, 'w').write('\n'.join(out))
    print(f"{path}: removed {removed}")
