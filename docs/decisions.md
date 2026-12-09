# Architecture decisions and assumptions

Status: initial proposed decisions. Update when the implementation differs. The original assignment leaves these choices to the candidate; these are not additional evaluator requirements.

| ID | Decision | Why / consequences |
|---|---|---|
| D01 | Modular NestJS monolith + PostgreSQL + TypeORM, shared Zod protocol, standalone simulator | Familiar stack; one transactional DB and minimal operational complexity. No Redis, broker, CQRS framework or microservices. |
| D02 | Immutable facts and on-demand results | Late facts automatically affect results; no stale projection or background race. Read cost grows with timer history; acceptable at club scale. |
| D03 | `(timer_id, seq)`, `race_id`, `(old_ring,new_ring)` are natural identities for their respective facts | Timer identity specified; others inferred as no event ID exists. Identical retries 204; conflicting timer/race payloads 409 and first accepted fact remains. No update event exists. Invalid conflicting inputs are outside order-independence guarantees. |
| D04 | Reset segment without check, or with contradictory check offsets, is unresolved | Prevent invented times. Initial segment uses zero offset per brief. Initial contradictory checks may be diagnosed but do not override specified initial clock behavior. A clock check is a comparison, not a clock adjustment. |
| D05 | Strictly after release, first corrected arrival, exact registered ring | Avoid divide-by-zero and selecting pre-release or repeated visits. Distance is registered loft distance; no mapping from timer to loft exists. |
| D06 | Ring replacement chains for cross-race analysis only | No ring change during a race; replacement has no effective time. Ambiguous graphs remain unmerged and flagged. No reliable way to infer unreported changes. |
| D07 | Sort by raw speed; exact tie by ring code-point order; numeric two-decimal rounding (half up) | Stable ordering even when displayed speeds match. |
| D08 | Unknown race returns 404; known empty race returns [] | Distinguish missing race from no arrivals. 204 for accepted event, 400 malformed, 409 conflicting identity, 5xx transient server failure. |
| D09 | Validate strict required field shapes; allow additive fields; positive finite distances and unique rings per race; safe integer seq of either sign | Avoid undefined flight speeds and duplicate entries. No assumed UUIDs, contiguous sequence, or timer naming convention. UTC instants retain supplied fractional seconds. PostgreSQL numeric stores exact epoch milliseconds. Extra fields do not determine semantic duplicate identity. |
| D10 | Consistent snapshot for result queries | Prevent seeing race/arrivals/clock context from different committed states. Reads are provisional; no race-finalization event. |
| D11 | One optional feature: observed pigeon reliability across stored races | Gives ring replacement practical value. Sample size and unresolved evidence qualify results; season date boundaries and confirmed-loss data not provided. Timer integrity reporting is a future enhancement. |
| D12 | Three Compose services, named DB volume, automatic migrations, official multiarch images | Matches mandatory startup/persistence/architecture requirements; avoid host-native dependencies. Actual amd64/arm64 test status must be reported, not assumed. |
| D13 | Fresh simulated races, stable per-event retry identity | Each live flight has a new race ID, independent timer streams and varied arrival times. Acknowledged events advance the stream. Opening the dashboard follows new flights by default. Fixed examples remain reproducible for tests. |

## Risks and limitations

- A missing reset cannot be inferred reliably before delivery; a result can change when it arrives. Gaps in sequence do not establish event loss.
- Arrival events have no independently reported loft identity; incorrect or malicious ring scans cannot be resolved from this protocol alone.
- Ring replacement graphs may contain impossible or incomplete data; unresolved identity is safer than false merging.
- If a real timer restarts its sequence numbering, the protocol identity contract is violated. Do not invent a reboot ID.
- No finish time, season ID, auth, weather feed, retention or production throughput target is specified. Do not fabricate those requirements.
- Sequence numbers must be exactly representable by the shared JavaScript JSON parser. The safe-integer bound is an implementation assumption. The brief specifies increasing sequence values and leaves their starting value open.

## Change log

- 2026-12-09, D09. The initial design assumed nonnegative sequences and millisecond clock precision. The brief only specifies increasing sequences and ISO 8601 UTC. Accept signed safe integers and retain fractional seconds so two valid instants within one millisecond can produce distinct results. The signed sequence and fractional UTC fixtures in [Testing](testing.md) specify the expected behavior for implementation.

- 2026-12-09, D07. Round positive speeds exactly halfway between hundredths upward. The ranking fixture checks 1.005 m/min rounds to 1.01.

Add date, decision ID, change, reason, and test evidence for substantive deviations. Do not rewrite original history to make an AI workflow look cleaner.

## Club dashboard

The API serves a local HTML, CSS and JavaScript dashboard at `/`. Its read-only `GET /dashboard/data` reads all race registrations and their relevant timer facts in a single PostgreSQL statement. The dashboard shares the clock resolver, ranking function and speed formatter with the results route. This keeps polling simple for a club-sized dataset. Loft return rates count one entry per registered ring per race and one return per ranked entry. The displayed fraction gives the sample size. Unresolved counts eligible-ring arrival records with unresolved clocks, including repeat scans.
