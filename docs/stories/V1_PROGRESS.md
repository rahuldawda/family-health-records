# Progress towards v1

Owner: requirements-analyst. The daily report uses the numbers from this file. Last check: **23 Dec 2026, evening**, `main` at 4a3c6bfc (after PR #154).
The full check was at c67b2425; since then only the cells of PRs #138 and #154 were checked, STORY-120 was added, and OD-039 was applied.
v1 is what OD-026 says, plus OD-036 to OD-039. The states come from reading code, tests and CI results; nobody ran the app for this count.

## Counting rule
- **Unit:** one story on one platform is one cell. Every cell counts 1; no weights.
- **Rows:** every story whose Release column in `TRACEABILITY.md` says v1, wholly or partly. Only its v1 criteria count.
- **Cells:** the platforms that the story's planned tests name. A rule in shared code (`packages/core`, `ui`, `i18n`) counts for web and
  for Android. "Backend" is the database, functions, scheduled jobs and the release and deploy workflows. The install guide counts as Android.
- **An app must call it.** Code that no app calls is not merged for that app, however many of its own tests pass.
- **State:** the worst state among the cell's v1 criteria.
  - `N`: a criterion is not built, or not met in what ships.
  - `T`: the code is merged, but a test that the story requires is missing.
  - `P<n>`: everything missing is in open PR n, including the fix of a known fault.
  - `M`: merged, called by the app, with tests on `main`.
- **Done %** is `M` divided by all cells of the platform. **Reachable %** is `M` plus `P`: what merging today's open PRs would give.
- New scope is a new row, so the total changes in view. No row is dropped without an owner decision; a split moves only what was decided.

**After a merge:** change that PR's `P<n>` cells to `M`, but only after checking that the app calls the code and that the story's tests
are on `main`. Then run the count, and update the table of counts and the date.

## State (`-` means no such cell)
```v1cells
#story web android backend
001 M M M
006 M M M
007 N N M
008 M M M
009 M M M
010 N N -
011 M M -
012 N N -
013 N N M
014 N N N
015 N N M
016 N N -
017 N N -
018 N N -
025 M M M
026 M M M
027 M M -
028 P114 P114 -
050 M M M
051 M M M
056 - - M
057 N N M
058 M M M
059 N N M
060 - - M
061 - - M
062 M M M
063 - - M
064 M M M
065 M M M
066 M M M
067 M N M
068 M M M
069 - N M
070 - - M
071 M M -
072 M M M
073 M M -
074 M M -
078 - M -
080 - M -
082 - - M
083 - - M
084 M T -
085 M M M
086 - - M
087 N N M
088 N N M
089 - N N
090 M M M
091 N N M
092 M M M
093 M M -
094 M M -
095 - M -
096 P125 P125 M
097 - - M
098 - - N
099 - - M
100 M M M
101 N N N
102 N N -
103 N N -
104 N N -
105 N N -
106 N N -
107 N N -
108 N N N
109 N N -
110 N N N
111 - N -
112 - - N
113 - - N
114 N N N
117 N N N
120 N N -
```

Count it, from the repo root:
```
awk '/^```v1cells/{f=1;next}/^```/{f=0} f&&!/^#/{n++;for(i=2;i<=4;i++)if($i!="-"){t[i]++;c[i,substr($i,1,1)]++}}
END{print n" stories";split("x web android backend",p," ");for(i=2;i<=4;i++)printf "%s cells=%d M=%d P=%d T=%d N=%d done=%.0f%% reachable=%.0f%%\n",p[i],t[i],c[i,"M"],c[i,"P"],c[i,"T"],c[i,"N"],100*c[i,"M"]/t[i],100*(c[i,"M"]+c[i,"P"])/t[i]}' docs/stories/V1_PROGRESS.md
```

## Counts on 23 Dec 2026, evening
**v1 as it is now, 76 stories:** with correcting and auto-accept (OD-036, OD-037), without deleting and the screen of changes (OD-039), with STORY-120.
| Platform | Cells | Merged | In an open PR | Test missing | Not built or not met | Done | Reachable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Web | 57 | 28 | 2 | 0 | 27 | **49%** | 53% |
| Android | 63 | 29 | 2 | 1 | 31 | **46%** | 49% |
| Backend | 50 | 40 | 0 | 0 | 10 | **80%** | 80% |

**What OD-039 changed** (owner, 23 Dec 2026: STORY-081, 115 and 116 to v1.1), with the two criteria added for it (team lead). No work was finished by it; the total got smaller.
| Platform | Before: cells, merged, done, reachable | After |
| --- | --- | --- |
| Web | 60, 29, 48%, 50% | 57, 28, 49%, 53% |
| Android | 66, 29, 44%, 45% | 63, 29, 46%, 49% |
| Backend | 51, 40, 78%, 78% | 50, 40, 80%, 80% |

STORY-096 on web and Android went from `N` to `P125`: what was not built was its check of the Trash flow, which goes with STORY-081.
STORY-087 on the web went from `M` to `N`: the corrections in the download (AC10) are new. STORY-112 has a new criterion too (AC7, removal on request) and was `N` already.

**The scope before OD-036 and OD-037, 72 stories,** to compare with the first reports. Without rows 113, 114, 117 and 120; 059 has a backend cell only, 084 Android and 087 web are `M`, and 096 web and Android wait for PR #125.
| Platform | Cells | Merged | In an open PR | Test missing | Not built or not met | Done | Reachable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Web | 53 | 29 | 2 | 0 | 22 | **55%** | 58% |
| Android | 59 | 30 | 2 | 0 | 27 | **51%** | 54% |
| Backend | 47 | 40 | 0 | 0 | 7 | **85%** | 85% |

- **PR #155 is open and not checked yet.** It says it brings the fixes for STORY-067, 069, 087, 088, 101 and the update check (089). Its cells still say
  `N`, so "Reachable" is too low until someone checks which criteria it completes.
- **STORY-120** (Home keeps its order) adds one cell on web and one on Android, both not started.
- **Up since the last count** (web 44%, Android 31%, backend 76%, at cc86b356): STORY-008, 009, 011, 025, 071 (PRs #113, #121), the backend of 013
  (#120), and Android 051 and 058 (#136). The apps call the code and the tests are on `main`.
- **Down, because a closer check found a criterion that is not met on `main`:** STORY-069 Android, 087 Android, 088 web and Android, 101 on all three
  (its AC10 is new), and the backend of 014 (AC-9, new). Nothing was removed.
- **Since then:** #138 completed STORY-068, 072 and 090 on Android (their flows ran and passed on `main`), and #154 the backend of 088 and 100.
- **S5-A12 (STORY-108) is the biggest step.** It should move cells of STORY-012, 015, 016, 017 and 018 as well. Until it merges, Trends, the summary
  and "Values to check" are built but have no real value to show.
- STORY-102 to 107 (layout C) are v1 and stay v1 (team lead, 23 Dec 2026).
- STORY-118 (v1.1 at the earliest) and STORY-119 wait for the owner and are not counted.
- **CI:** 4a3c6bfc (after #154) passed completely: every web shard, every Android part, database and functions. The runs of f5b6ae69 (#138) and
  c67b2425 (#147) had failed; the failure of c67b2425 (web shard 5, STORY-008 AC-2 on WebKit) did not come back.

## Why a cell is N or T
| Story | Cell | What is missing |
| --- | --- | --- |
| 007 page removal | web, Android | AC3, AC7: every threshold under `removal` in `thresholds.json` is null, so no page is removed. The test for it returns early in that case and stays green |
| 010 same date, lab and values | web, Android | AC1, 2, 5: the comparison has no caller. STORY-108, A12-Q3 asks where it belongs |
| 012 reading values | web, Android | No app calls the parser. STORY-108 |
| 013 confident or doubtful | web, Android | The same. Also needs #125 (AC8) |
| 014 values to check | web, Android, backend | AC-9: a corrected number keeps the High or Low of the wrong number; the database rule is on `fix/flag-cleared-on-correction`, no PR yet. The other criteria: #125. The status from the printed number is on `fix/a11-android-unpinned` |
| 015 to 018 source, ranges, names, units | web, Android | The rules exist and are tested in `packages/core`, but reach no saved value. STORY-108. STORY-015 AC2, 3 and 7 ("See on report") also need the page view |
| 059 edit controls | web, Android | No screen lets a person edit a value. STORY-114 |
| 057 encryption version | web, Android | AC5: the "update the app" screen (`DocumentUpdateApp`) is not mounted. Done on `feat/s5-b9-followups`, no PR yet |
| 067 join | Android | AC10: App Link and the scanner inside the app |
| 069 remove a member | Android | AC2: someone who was removed while offline is sent to sign-in instead of the "removed" screen. Fix in PR #155, by its description |
| 113 (v1 part), 114, 117 correct, record, auto-accept on | as in the table | Written on 23 Dec 2026 (OD-036 to OD-039). Not started. 114 also has the line "ask to remove" on the report page (AC15, new) |
| 084 source deleted | Android | `T`: AC2 is in v1 now and its Android flow is not written; the component test exists |
| 120 Home order | web, Android | Written on 23 Dec 2026, not started. After PR #114, before the first family build |
| 087 export | web, Android | AC10 (new, 23 Dec): the corrections in the download, after STORY-113. Android also: the export can never save its file. Fix in PR #155, by its description |
| 088 delete account | web, Android | AC13, AC14 (added 23 Dec): the buttons of the owner's screen do not end at "Transfer ownership" everywhere: Calm on the web goes to Home, Android to the family list. A fix for AC13 on Android is on `feat/story-110-agree-again-ui`. The Android flows are on the branch of 087 |
| 101 consent and withdrawal | all | AC10 (new, 23 Dec): undoing a withdrawal does not check that the text agreed to is the current one. Comes with STORY-110 |
| 089 release and update | Android, backend | Update check (AC3 to 8), APK for `main` (AC2), all planned tests |
| 091 consent | web, Android | AC9: the texts for a managed adult and for a child still have places to fill in |
| 098 backups | backend | AC8, 9: replaying deletions after a restore. PR #138 repaired the first run of backup and restore |
| 102 to 107 layout C | web, Android | Not started |
| 108 to 112 | as in the table | Written on 23 Dec 2026, not merged. 108, 109 and 110 are being built. 112: the checks of AC1 to 3 are on `main`; AC4 is not built and the planned test is missing; AC7 (removal on request, new) waits for STORY-113 |


**Checked and left as `M`:** shared functions that no app calls, where the app does the same job with other tested code (for example
the chart layout of STORY-026 and the emergency card of STORY-051); and STORY-099, whose storage routing runs in the backend.
**Not checked:** owner settings, provider accounts, and how anything behaves on a real phone.
