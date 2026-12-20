# Disclaimer wording (STORY-090 AC1, AC3, AC5; plan row S5-B1)

Owner: compliance-reviewer. Drafted 20 Dec 2026. **This is compliance guidance, not legal advice. Have a qualified Indian privacy or health-law lawyer review it before friends' families are invited (OD-009).**

## Proposed text (English)

| Key | Where | Text |
| --- | --- | --- |
| `disclaimer.footer` (proposed replacement) | Footer on every screen with values or trends, Doctor Mode, emergency card, visit summary | This app is not a medical device. It does not diagnose or give medical advice. Numbers can be wrong, so check them against your report. Always consult a doctor before any health decision. |
| first-run step and About | CONSENT.md C6, unchanged | "This app is **not a medical device**. It stores your reports and shows the numbers that are printed on them. It does not diagnose, treat, or give medical advice. Numbers read by the app can be wrong: always check them against your report. **Always consult a doctor** before making any health decision." |

Footer facts: four short sentences, 33 words, no jargon, no semicolon, no abbreviations. Each sentence is one idea, so a line break at 200% text never splits a thought. It says what the app is not, why numbers need checking, and what to do. It matches C6 in meaning, so a person who read C6 at first run sees the same message again. Words follow the glossary ("reports", not "papers").

AC1 needs the phrases "not a medical device" and "consult a doctor" (lowercase as written here); both appear.

## NOT applied in this PR (needs the team lead)

The current catalogue string is `disclaimer.footer` = "Not a medical device; consult a doctor." in `packages/i18n/locales/en/common.json`. It is asserted word for word by QA's STORY-073 calm-shell tests (web unit, mobile unit, web e2e) and quoted in design docs (NAVIGATION.md, visit-summary, doctor-mode, public-pages). Changing it breaks those tests, and the rule is that QA's acceptance tests pass unchanged. A new key would fail `node packages/i18n/src/check-keys.ts` (unused key) until a component uses it. So this PR changes no JSON.

To adopt: the team lead has QA re-pin the three tests, then one edit replaces the string in `common.json`. Moving it to `locales/en/disclaimer.json` (empty today, spread after `common`) must carry the whole `disclaimer` object, or the footer key disappears.

The existing one-line text is not wrong, but it says nothing about not diagnosing or giving advice and does not warn that numbers can be wrong. The semicolon is harder for older readers.

## Source check, 20 Dec 2026

| Source | Status |
| --- | --- |
| Apple App Store Review Guideline 1.4.1, https://developer.apple.com/app-store/review/guidelines/ | VERIFIED 20 Dec 2026. Text: "Apps should remind users to check with a doctor in addition to using the app and before making medical decisions." The page also says medical apps "may be reviewed with greater scrutiny" and must "clearly disclose data and methodology to support accuracy claims". |
| Google Play Health apps policy, https://support.google.com/googleplay/android-developer/answer/16679511 | UNVERIFIED: `support.google.com` is blocked in this session. CONSENT.md C6 says the wording matches Play's "not a medical device" statement and consult-a-professional reminder (checked 19 Dec 2026); not re-read today and not relied on. Re-read before the first store submission. |

No store rule I could read today dictates an exact sentence, placement or font size. Apple asks for a reminder to check with a doctor. The rest (not a medical device, does not diagnose, numbers can be wrong) is our own safety choice, from the PRD principle "no diagnosis, no AI-written medical advice" and CONSENT.md C6.

## Display notes for design and QA (AC5)

- Whole sentences wrap freely; no fixed height, no truncation. At 200% the footer is about 10 to 12 lines on a 360 dp phone; it sits at the end of the scrolling content and never covers a value.
- Other-language catalogues (later) keep the same four statements, not a word count.
- Printed visit summary: same text at 11 pt (design visit-summary).
