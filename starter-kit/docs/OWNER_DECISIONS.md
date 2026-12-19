# Owner decisions

Open questions first, newest at the top. The owner answers inline under "Answer".

## Open
(none yet)

## Decided (19 Dec 2026)
| Decision | Choice |
| --- | --- |
| Audience | About 15 family members, then friends' families; invite-only |
| Region | India: DPDP Act, mg/dL by default, ABHA later |
| Platforms | Android APK and web app now; iOS from the same code later |
| Distribution | Private signed APK on GitHub Releases; no store accounts yet; store rules still followed |
| Tech stack | TypeScript monorepo: Expo (React Native), React + Vite, shared core |
| Backend | Supabase free tier with a keep-alive job (Cloudflare Workers + D1 considered, not chosen) |
| Document storage | Cloudflare R2 first, then Backblaze B2 from about 9 GB on R2; strictly $0 a month |
| Card on file | Allowed, with billing alerts |
| Backups | Nightly encrypted database dump to B2, 7 days kept; documents: 30-day trash only |
| Encryption | Provider encryption + RLS in the MVP; on-device document encryption in v1.1 |
| Visibility | Every group member sees every profile; access per profile, not per document |
| Roles | Simple, group-wide matrix in docs/PRD.md: owner all; caregiver any profile; member own profile; viewer read-only |
| Groups | One group per person in the MVP; data model ready for more |
| Leaving | Allowed with the owner's approval; leaver takes own profile and documents |
| PDF optimisation | Automatic; blank, graph and summary pages removed; only the optimised copy kept |
| Verification | Confidence-based; uncertain values and AI suggestions wait for review |
| Deleted documents | 30-day trash; confirmed values stay, labelled "source deleted" |
| Handwriting | Stored and labelled; opt-in cloud reading later |
| Offline | Own records viewable offline; others' not cached |
| Doctor Mode | No lock; one person at a time |
| Languages | English at launch; Hindi in v1.1 |
| On-device AI | Gemini Nano in the MVP on supported Android phones |
| Sign-in | Google only in the MVP |
| Web framework | React + Vite (Next.js considered, not chosen) |
| Approval gate | Team stops for owner approval after the discovery documents |
| App name | Working name until the owner picks one |

## Entry template
### OD-xxx: <title> (raised <date>)
Context: <two sentences>
Options: A) ... B) ...
Recommendation: <option and why>
Cost of waiting: <what is blocked>
Meanwhile: <what the team does>
Answer:
