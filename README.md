# Starter kit: family health records app

Copy everything here, including the hidden `.claude` folder and `.gitignore`, into an empty
project folder. Then paste KICKOFF_PROMPT.md into Claude Code running Opus 5.5.
Needs Claude Code v2.1.295 or later and Node.js.

- CLAUDE.md: the short set of rules every agent reads.
- .claude/rules/ui.md: UI rules, loaded only when an agent works on UI files.
- docs/PRD.md: 36 MVP requirements, the role matrix, v1.1 and later, provider limits.
- docs/OWNER_DECISIONS.md: decisions made so far, and where new questions land.
- docs/team/TEAM_LEAD.md: how the main session plans, delegates, reviews and escalates.
- .claude/agents/: 16 agent definitions. .claude/agents-parked/: iOS agents for later
  (outside .claude/agents/, so they aren't loaded).
- .claude/settings.json and .claude/hooks/: turn off subagent nesting, and add guardrails. They
  block .env and key files, private fixtures, approved tests, secrets in edits, force pushes and
  pushes to main, and subagent edits under .claude/. They also lint after edits and run
  `test:changed` once before a coding agent stops. These are guardrails, not a security boundary:
  CI and the GitHub ruleset on main are the real gates.
