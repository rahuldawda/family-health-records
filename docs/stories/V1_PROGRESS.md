# Progress towards v1

Owner: requirements-analyst. The daily report uses the numbers from this file. Last check: **24 Dec 2026, about 01:00 UTC**, `main` at d9007ba1 (after PR #166)
and PR #170 (46150d0c; its later commits change tests, CI and settings only). The full check was at c67b2425; since then only the cells of the merged PRs and of #170 were checked.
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
  - **Strict:** a fault in what ships makes the cell `N`, also when the code is merged and its tests pass (team lead, 24 Dec 2026).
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
012 P170 P170 -
013 N N M
014 N N M
015 P170 P170 M
016 P170 P170 -
017 P170 P170 -
018 P170 P170 -
025 M M M
026 N N M
027 M M -
028 N N -
050 M M M
051 M M M
056 - - M
057 M M M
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
069 - M M
070 - - M
071 M M -
072 M M M
073 M M -
074 M M -
078 - M -
080 - M -
082 - - M
083 - - M
084 M P170 -
085 M M M
086 - - M
087 N N M
088 M M M
089 - M M
090 M M M
091 N N M
092 M M M
093 M M -
094 M M -
095 - M -
096 M M M
097 - - M
098 - - M
099 - - M
100 M M M
101 P170 P170 P170
102 N N -
103 N N -
104 N N -
105 N N -
106 N N -
107 N N -
108 P170 P170 P170
109 M M -
110 P170 P170 P170
111 - N -
112 - - N
113 - - N
114 N N N
117 N N N
120 M M -
```

Count it, from the repo root:
```
awk '/^```v1cells/{f=1;next}/^```/{f=0} f&&!/^#/{n++;for(i=2;i<=4;i++)if($i!="-"){t[i]++;c[i,substr($i,1,1)]++}}
END{print n" stories";split("x web android backend",p," ");for(i=2;i<=4;i++)printf "%s cells=%d M=%d P=%d T=%d N=%d done=%.0f%% reachable=%.0f%%\n",p[i],t[i],c[i,"M"],c[i,"P"],c[i,"T"],c[i,"N"],100*c[i,"M"]/t[i],100*(c[i,"M"]+c[i,"P"])/t[i]}' docs/stories/V1_PROGRESS.md
```

## Counts on 24 Dec 2026, about 01:00 UTC
**v1, 76 stories:** with correcting and auto-accept (OD-036, OD-037), without deleting and the screen of changes (OD-039), with STORY-120.
| Platform | Cells | Merged | In PR #170 | Test missing | Not built or not met | Done: `main` | `main` with #170 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Web | 57 | 32 | 8 | 0 | 17 | **32, 56%** | **40, 70%** |
| Android | 63 | 35 | 9 | 0 | 19 | **35, 56%** | **44, 70%** |
| Backend | 50 | 43 | 3 | 0 | 4 | **43, 86%** | **46, 92%** |
| All | 170 | 110 | 20 | 0 | 40 | **110, 65%** | **130, 76%** |

When #170 is merged, change every `P170` to `M`: the last column is then what is done.

**Since the count before it** (`main` at 6905dba1: 30, 33 and 41, together 104):
- **Now `M`, 8 cells:** 014 backend (#156); 057 web and Android (#164: the "update the app" screen is mounted); 088 web and Android (#161); 098 backend (#158, #163);
  120 web and Android (#166).
- **Now `N`, 2 cells:** 026 web and Android, so `main` is up by 6. The fault below is older than the last count, which did not know it. By the strict rule that count was 102.
- **Merged, but still `N` for the same fault:** 014 web and Android (#156), 028 web and Android (#114).
- **`P170`, 20 cells:** 108, 110 and 101 on all three; 012, 015, 016, 017 and 018 on web and Android, because the apps now read and save values; 084 Android, whose flow exists.

**The fault:** a number printed with separators, such as "1,20,000", gets no High or Low from the printed range; the app shows "No range on report". Fix: `fix/grouped-number-status`.
It brings back 6 cells: 136 of 170 (80%) with #170.

**What is left after #170, 40 cells.** Built on branches: the fault (6), layout C (12), 114 (3), 059 (2), 113 (1), 087 (2), 010 (2), 112 (1), together 29: they would give 159 (94%).
Eleven wait for the owner: 007 (2), 117 (3) with 013 (2), 091 (2), 067 (1), 111 (1). **90% is 153 cells.**

- **Android flows.** On earlier commits of #170's parts, two flows had not passed: STORY-015 "See on report", Standard (killed at its time limit, since split in two), and STORY-108 save values
  (second run, since changed). Their cells count on the code and the lower tests; look at the run of #170 before relying on them.
- STORY-118 (v1.1 at the earliest) and STORY-119 wait for the owner and are not counted. STORY-028 AC8 is v1.1 and is built.
- **CI:** ed994ff0 (#164) is the last complete green run on `main`. See docs/STATUS.md.
- The table for the scope before OD-036 and OD-037 is no longer kept; its last version is in this file at 6905dba1 plus #159.

## Why a cell is N
| Story | Cell | What is missing |
| --- | --- | --- |
| 007 page removal | web, Android | AC3, AC7: no page is removed today. `feat/story-007-page-removal` removes only pages that are provably blank; AC3 and REQ-004 also name graph and summary pages. Waits for the owner |
| 010 same date, lab and values | web, Android | AC1, 2, 5: the comparison has no caller. Built on `feat/story-010-same-report` |
| 013 confident or doubtful | web, Android | AC1 needs the server switch, STORY-117. #170 brings the routing and the saving |
| 014 values to check | web, Android | AC-9: the status does not come from the printed range when the number has separators |
| 026 one trend | web, Android | AC-2: the same fault, on the chart |
| 028 summary | web, Android | AC-4: the same fault, in the "Out of range" section |
| 059 edit controls | web, Android | No screen lets a person edit a charted value. Comes with STORY-114 |
| 067 join | Android | AC10: the App Link is in #170 but off until the release settings exist; the scanner inside the app is on `feat/story-067-invite-scanner` and waits for the owner |
| 087 export | web, Android | AC10: the corrections in the download. Built with STORY-113 |
| 091 consent | web, Android | AC9: the texts for a managed adult and for a child still have places to fill in. Waits for the owner |
| 102 to 107 layout C | web, Android | Built on `feat/layout-c-2`, not merged |
| 111 install guide | Android | AC7: three marked places wait for the app name, the web address and the pictures |
| 112 checks before a release | backend | AC7 (removal on request): `feat/story-112-remove-on-request`, after STORY-113. AC1 to AC6 are on `main` (#160) |
| 113 (v1 part), 114 correct and record | as in the table | Built on `feat/story-114-all`, not merged |
| 117 auto-accept on | all | The switch is off. It waits for the rules of `fix/a12-certain-file`, for STORY-114, and for the owner (floor of 120 not reached) |

**Checked and not held against a cell:** shared functions that no app calls, where the app does the same job with other tested code (for example
the chart layout of STORY-026 and the emergency card of STORY-051); and STORY-099, whose storage routing runs in the backend.
**Not checked:** owner settings, provider accounts, and how anything behaves on a real phone.
