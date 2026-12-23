# Progress towards v1

Owner: requirements-analyst. The daily report uses the numbers from this file. Last full check: **23 Dec 2026**, `main` at cc86b356.
v1 is what OD-026 says, plus OD-036 to OD-038. The states come from reading code, tests and CI results; nobody ran the app for this count.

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
008 P121 P121 M
009 P121 P121 P121
010 N N -
011 P121 P121 -
012 N N -
013 N N P120
014 P125 P125 M
015 N N M
016 N N -
017 N N -
018 N N -
025 P113 P113 P113
026 M M M
027 M M -
028 P114 P114 -
050 M M M
051 M P136 M
056 - - M
057 N N M
058 M P136 M
059 N N M
060 - - M
061 - - M
062 M M M
063 - - M
064 M M M
065 M M M
066 M M M
067 M N M
068 M T M
069 - M M
070 - - M
071 P113 P113 -
072 M T M
073 M M -
074 M M -
078 - M -
080 - M -
081 N N -
082 - - M
083 - - M
084 M T -
085 M M M
086 - - M
087 M T M
088 M T M
089 - N N
090 M T M
091 N N M
092 M M M
093 M M -
094 M M -
095 - M -
096 N N M
097 - - M
098 - - N
099 - - M
100 M M M
101 M T M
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
115 N N N
116 N N -
117 N N N
```

Count it, from the repo root:
```
awk '/^```v1cells/{f=1;next}/^```/{f=0} f&&!/^#/{n++;for(i=2;i<=4;i++)if($i!="-"){t[i]++;c[i,substr($i,1,1)]++}}
END{print n" stories";split("x web android backend",p," ");for(i=2;i<=4;i++)printf "%s cells=%d M=%d P=%d T=%d N=%d done=%.0f%% reachable=%.0f%%\n",p[i],t[i],c[i,"M"],c[i,"P"],c[i,"T"],c[i,"N"],100*c[i,"M"]/t[i],100*(c[i,"M"]+c[i,"P"])/t[i]}' docs/stories/V1_PROGRESS.md
```

## Counts on 23 Dec 2026, after OD-037 (78 stories)
| Platform | Cells | Merged | In an open PR | Test missing | Not built | Done | Reachable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Web | 59 | 26 | 7 | 0 | 26 | **44%** | 56% |
| Android | 65 | 20 | 9 | 7 | 29 | **31%** | 45% |
| Backend | 51 | 39 | 3 | 0 | 9 | **76%** | 82% |

- **Why the numbers fell on 23 Dec.** Nothing was lost. The owner moved correcting, deleting and their history into v1 (OD-036, OD-037): six new
  rows (081, 113 to 117), and new v1 criteria for 059, 084 and 096. Before that: web 49%, Android 36%, backend 83%.
- **Not counted yet:** the check is at cc86b356. PRs #113, #120, #121 and #136 have merged since; their cells still say `P` until someone checks
  the calls and the tests. STORY-118 and 119 wait for the owner and are not counted.
- **S5-A12 (STORY-108) is the biggest step.** It should move the cells of STORY-012, 015, 016, 017 and 018 as well, twelve cells on web and
  Android with its own two. Until it merges, Trends, the summary and "Values to check" are built but have no real value to show.
- STORY-102 to 107 (layout C) are counted, because their stories say v1. OD-026's list of v1 does not name them; the team lead has the
  question for the owner. Without them: web 49%, Android 34%, backend 76%.
- The first report of 23 Dec said web 54%, Android 51%, backend 86%. It counted code that no app calls, and it did not have
  STORY-108 to 112 yet.
- Corrected later on 23 Dec: Android 42% became 36%, because the flows of STORY-068, 072, 090 and 101 were never run by CI.

## Why a cell is N or T
| Story | Cell | What is missing |
| --- | --- | --- |
| 007 page removal | web, Android | AC3, AC7: every threshold under `removal` in `thresholds.json` is null, so no page is removed. The test for it returns early in that case and stays green |
| 010 same date, lab and values | web, Android | AC1, 2, 5: the comparison has no caller, on #121 either. STORY-108, A12-Q3 asks where it belongs |
| 012 reading values | web, Android | No app calls the parser. STORY-108 |
| 013 confident or doubtful | web, Android | The same. Also needs #120 (database) and #125 (AC8) |
| 015 to 018 source, ranges, names, units | web, Android | The rules exist and are tested in `packages/core`, but reach no saved value. STORY-108 |
| 059 edit controls | web, Android | No screen lets a person edit a value. STORY-114, 115 |
| 057 encryption version | web, Android | AC5: the "update the app" screen (`DocumentUpdateApp`) is not mounted, on #113 either |
| 067 join | Android | AC10: App Link and the scanner inside the app |
| 068, 072, 090, 101 | Android | `T`: the Android flows exist, but no CI job runs them. All passed on `test/android-unrun-flows` on 23 Dec except the offline disclaimer flow, whose expectation was wrong and is corrected; the cells change when that branch is on `main` |
| 081, 113 to 117 correct and delete, history, auto-accept on | as in the table | Written on 23 Dec 2026 (OD-036 to OD-038). Not started |
| 084 source deleted | Android | `T`: AC2 is in v1 now and its Android flow is not written; the component test exists |
| 087 export, 088 delete account | Android | `T`: the flows are on `test/story-087-088-android-flows`. STORY-088 passed; STORY-087 showed that the export could never save on Android (`fix/story-087-android-export`) |
| 089 release and update | Android, backend | Update check (AC3 to 8), APK for `main` (AC2), all planned tests |
| 091 consent | web, Android | AC9: the texts for a managed adult and for a child still have places to fill in, on #119 too |
| 096 no health data in logs | web, Android | AC3 for deleting and restoring: needs STORY-081. The other criteria: #125 |
| 098 backups | backend | AC8, 9: replaying deletions after a restore |
| 102 to 107 layout C | web, Android | Not started |
| 108 to 112 | as in the table | Written on 23 Dec 2026, not merged. 108 is being built |

STORY-051 and 058 on Android wait for #136: app start can stay on "Loading" when the network does not answer.

**Checked and left as `M`:** shared functions that no app calls, where the app does the same job with other tested code (for example
the chart layout of STORY-026 and the emergency card of STORY-051); and STORY-099, whose storage routing runs in the backend.
**Not checked:** owner settings, provider accounts, and how anything behaves on a real phone.
