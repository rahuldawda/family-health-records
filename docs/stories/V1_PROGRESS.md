# Progress towards v1

Owner: requirements-analyst. The daily report uses the numbers from this file. Last check: **23 Dec 2026, late evening**, `main` at 6905dba1 (after PR #155).
The full check was at c67b2425; since then only the cells of PRs #138, #154, #125 and #155 were checked. #114, #156, #157 and #158 are open.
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
014 P156 P156 P156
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
084 M T -
085 M M M
086 - - M
087 N N M
088 N N M
089 - M M
090 M M M
091 N N M
092 M M M
093 M M -
094 M M -
095 - M -
096 M M M
097 - - M
098 - - P158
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
109 M M -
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

## Counts on 23 Dec 2026, late evening
**v1 as it is now, 76 stories:** with correcting and auto-accept (OD-036, OD-037), without deleting and the screen of changes (OD-039), with STORY-120.
| Platform | Cells | Merged | In an open PR | Test missing | Not built or not met | Done | Reachable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Web | 57 | 30 | 2 | 0 | 25 | **53%** | 56% |
| Android | 63 | 33 | 2 | 1 | 27 | **52%** | 56% |
| Backend | 50 | 41 | 2 | 0 | 7 | **82%** | 86% |

**Since the count before it** (same 76 stories, `main` at 4a3c6bfc: web 49%, Android 46%, backend 80%), by PRs #125 and #155:
- **Now `M`:** STORY-096 web and Android, 109 web and Android, 069 Android, 089 Android and backend. The apps call the code and the tests are on `main`.
  Not proved by that: no real release has been run (089), and the owner's contact address is not set (109).
- **Now `P156`:** STORY-014 on all three. #125 brought every criterion but AC-9; its database rule is in PR #156.
- **Now `P158`:** STORY-098 backend. PR #158 holds the replay of deletions (AC8, AC9) and its tests.
- **Still `N` after #155:** STORY-067 Android (AC10), 087 web and Android (AC10), 088 web and Android (AC13, AC14) and 101 (AC10). #155 did bring the
  Android save of the download (087). STORY-057 AC5 is not in #155.

**What OD-039 changed** (owner, 23 Dec 2026: STORY-081, 115 and 116 to v1.1): 3 web, 3 Android and 1 backend cell left the count, so the total got smaller.
No work was finished by it: web went from 48% to 49%, Android from 44% to 46%, backend from 78% to 80%.

**The scope before OD-036 and OD-037, 72 stories,** to compare with the first reports. Without rows 113, 114, 117 and 120; 059 has a backend cell only, 084 Android and 087 web are `M`.
| Platform | Cells | Merged | In an open PR | Test missing | Not built or not met | Done | Reachable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Web | 53 | 31 | 2 | 0 | 20 | **58%** | 62% |
| Android | 59 | 34 | 2 | 0 | 23 | **58%** | 61% |
| Backend | 47 | 41 | 2 | 0 | 4 | **87%** | 91% |

- **S5-A12 (STORY-108) is the biggest step.** With it, cells of STORY-012, 016, 017 and 018 move as well. Until it merges, Trends, the summary
  and "Values to check" are built but have no real value to show.
- STORY-102 to 107 (layout C) are v1 and stay v1 (team lead, 23 Dec 2026): 12 cells, not started.
- STORY-118 (v1.1 at the earliest) and STORY-119 wait for the owner and are not counted.
- **CI:** the last commit of #155 (b1f75521) passed every web shard, every Android part, database and functions. On `main` the runs of 7b2d844e (#125)
  and 6905dba1 (#155) had not finished at this check; the last complete green run on `main` is 4a3c6bfc (#154).

## Why a cell is N or T
| Story | Cell | What is missing |
| --- | --- | --- |
| 007 page removal | web, Android | AC3, AC7: every threshold under `removal` in `thresholds.json` is null, so no page is removed. The test for it returns early in that case and stays green |
| 010 same date, lab and values | web, Android | AC1, 2, 5: the comparison has no caller. STORY-108, A12-Q3 asks where it belongs |
| 012 reading values | web, Android | No app calls the parser. STORY-108 |
| 013 confident or doubtful | web, Android | The same: no app routes or saves a value (AC8 is done, #125). AC1 also needs the server switch, STORY-117 |
| 014 values to check | web, Android, backend | `P156`: AC-9, a corrected number keeps the High or Low of the wrong number until the database rule of PR #156 is merged. The rest is on `main` |
| 015 to 018 source, ranges, names, units | web, Android | The rules exist and are tested in `packages/core`, but reach no saved value. STORY-108. STORY-015 AC2, 3 and 7 ("See on report") also need the page view |
| 028 summary | web, Android | `P114` |
| 059 edit controls | web, Android | No screen lets a person edit a value. STORY-114 |
| 057 encryption version | web, Android | AC5: the "update the app" screen (`DocumentUpdateApp`) is not mounted. Done on `feat/s5-b9-followups`, no PR yet |
| 067 join | Android | AC10: App Link and the scanner inside the app |
| 113 (v1 part), 114, 117 correct, record, auto-accept on | as in the table | The server part of 113 and 114 is being built, nothing merged. The "ask to remove" line (114 AC15) is on `app/batch-dec24` |
| 084 source deleted | Android | `T`: AC2 is in v1 now and its Android flow is not written; the component test exists |
| 120 Home order | web, Android | Tests written (`qa/s5-120-amend`), not built. After PR #114, before the first family build |
| 087 export | web, Android | AC10: the corrections in the download, after STORY-113 |
| 088 delete account | web, Android | AC13, AC14: the buttons of the owner's screen do not end at "Transfer ownership" everywhere: Calm on the web goes to Home, Android to the family list. Fix and both flows are on `app/batch-dec24`, no PR yet |
| 101 consent and withdrawal | all | AC10 (new, 23 Dec): undoing a withdrawal does not check that the text agreed to is the current one. Comes with STORY-110 |
| 091 consent | web, Android | AC9: the texts for a managed adult and for a child still have places to fill in |
| 098 backups | backend | `P158`: AC8, 9, replaying deletions after a restore. Owner settings for backups are missing, so no hosted backup exists yet; that is not counted here |
| 102 to 107 layout C | web, Android | Not started |
| 108, 110 | all | Being built, not merged. 108: `feat/s5-a12-save-values` and `fix/a12-wrong-sample-or-person`. 110: `feat/story-110-agree-again-ui` |
| 111 install guide | Android | AC7: three marked places wait for the app name, the web address and the pictures |
| 112 checks before a release | backend | AC4 (the client id inside the APK) is not built and its planned test is missing. AC7 (removal on request): the runbook is in PR #157; its step for the change history waits for STORY-113 |

**Checked and left as `M`:** shared functions that no app calls, where the app does the same job with other tested code (for example
the chart layout of STORY-026 and the emergency card of STORY-051); and STORY-099, whose storage routing runs in the backend.
**Not checked:** owner settings, provider accounts, and how anything behaves on a real phone.
