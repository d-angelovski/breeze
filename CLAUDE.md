# CLAUDE.md — Claude Code instructions

@AGENTS.md

The imported AGENTS.md is the canonical shared instruction file. Read it before planning or editing. If it is not loaded automatically, open it explicitly. Do not duplicate its rules here.

## Claude-specific workflow

- Start by inspecting the repository, git status, and the relevant documents under `docs/`. Read the protocol and decisions before changing domain behavior.
- Work in small, reviewable slices. For larger changes, plan first and identify touched files, invariants, and acceptance tests. Keep the four-hour assignment deadline and the human Tech Lead's scope decisions authoritative.
- Prefer an independent reviewer/test agent after implementation when available. Give each parallel agent exclusive file ownership; only the lead changes shared contracts/migrations after review. Do not claim subagents were run if they were unavailable.
- Before finishing, run the relevant checks, inspect the diff, record factual agent activity in `docs/ai-workflow.md`, and report any failing/skipped checks or unresolved issues. Do not perform destructive commands, publish, or commit unless authorized.

Suggested first task: implement the protocol schemas and deterministic domain tests before optional analytics or UI. See `docs/implementation-plan.md` for the sequencing.
