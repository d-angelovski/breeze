# Four-hour delivery plan

The assignment limits total work to four hours. This is a proposed allocation, not evidence of work performed. Start the timer according to the assignment; do not hide planning or agent preparation time. Stop at the deadline, preserve partial work, and report gaps.

| Elapsed | Target | Exit criterion |
|---|---|---|
| 00:00–00:20 | Confirm design, establish Git history, initialize workspace, agree protocol and tests | Canonical schemas, documented decisions, focused agent tasks |
| 00:20–01:00 | API scaffold, DB migration, Docker, ingestion | Durable POST with idempotency; compose startup/readiness |
| 01:00–02:00 | Pure clock and ranking logic, GET results | Explicit expected values and late/reordered fact tests pass |
| 02:00–02:40 | Simulator, real DB E2E, adversarial permutations | Simulator runs independently and required protocol verified |
| 02:40–03:30 | Verify the required delivery from a clean clone | Plain `docker compose up` starts all three services. Run tests using Docker alone, check results survive down/up, and record actual amd64/arm64 evidence or gaps. |
| 03:30–04:00 | Fix remaining required issues and finalize reviewer instructions | Summarize verified commands and omissions. Only use spare time for reliability analytics if the required checks pass and the final revision can be verified within the deadline. |

## Suggested agent ownership

Human lead: architecture, acceptance criteria, integration, review and deadline. Agent A: shared protocol and Nest ingestion/storage/migrations. Agent B: pure timer/race algorithms and unit tests (coordinate shared contract first). Agent C: simulator and deterministic scenarios. Independent QA/reviewer: adversarial fixtures, integration review and correctness checks. These are suggested roles, not a claim that these agents were used. If parallel agents are unavailable, perform the tasks sequentially. Do not give concurrent agents overlapping migrations, lockfile or shared schema changes.

## Initial agent prompt

Read AGENTS.md and docs. Inspect existing repo and git status. Implement only your assigned slice. State assumptions, file ownership, acceptance tests and commands. Keep public protocol unchanged, use deterministic fixtures and no cloud services. Report actual test outputs, remaining issues and changed files. Record factual work in docs/ai-workflow.md. Do not expand scope or perform destructive actions.

## Submission checklist

- Root README with 5-minute quickstart, architecture summary, endpoint examples, test and verification commands, assumptions and limitations.
- `docker compose up` starts API, DB and simulator; migrations automatic, health checks configured; no host dependency other than Docker for reviewer path.
- `docker compose down` / `up` retains results.
- Tests and scripts committed; no secrets, build output or vendor directories in Git.
- Agent instructions and factual activity log present; retain original commit history without squash.
- Clean clone in separate directory tested; report actual host architecture and any untested one.
- Record incomplete items when time expires. Submit repository URL (or archive including `.git`) with CV.
