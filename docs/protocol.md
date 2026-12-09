# Protocol and deterministic domain rules

Source: [assignment](https://tl-brief-a01fqoiw2rhoy8.pages.dev/). Wire names and required response are fixed. Additional validation and ambiguous behavior are decisions, not requirements from the brief.

## HTTP contract

`POST /events` accepts one JSON object, discriminated by `type`. The proposed successful status is 204, including identical retries. Invalid structure: 400. Conflicting payload for an existing identity: 409. Durable storage failure: 5xx. Do not require an event envelope or additional fields.

| type | Fields besides type |
|---|---|
| race | `race_id`, `release_at`, `entries` (array of `{ring, loft_id}`), `distances_m` (map from loft ID to distance in metres) |
| arrival | `timer_id`, `seq`, `race_id`, `ring`, `clock` |
| power_on | `timer_id`, `seq`, `clock` |
| clock_check | `timer_id`, `seq`, `clock`, `true_time` |
| ring_replaced | `old_ring`, `new_ring` |

Treat IDs as opaque nonempty strings and preserve case. Validate UTC ISO 8601 timestamps, finite positive distances for every registered loft, unique entry rings, and safe integer sequence numbers. No UUID or ring formatting restrictions; no assumptions about contiguous sequences or initial sequence number. Accept valid events even if their related race or timer facts do not exist yet. Use `Z` or equivalent zero-offset UTC notation; canonicalize instants for equality. Preserve the fractional seconds supplied on the wire through retry comparison, clock correction and the strict release cutoff. When parsing, convert the whole UTC second to an epoch value and retain the fractional digits separately from the JavaScript Date conversion. Trailing fractional zeroes denote the same instant. Ignore additive unknown fields after validation; reject unknown event types. Never add required fields absent from the assignment.

`GET /races/{race_id}/results` returns an array of `{ "ring": "UA-26-0001", "speed_m_per_min": 1234.56 }`, descending by speed. Return `[]` for a known race with no eligible arrivals and 404 for an unknown race. Use numeric speed (not a string). JSON numbers need not display trailing zeroes.

## Clock reconstruction

Every timer has its own timeline independent of other timers. Sort all relevant timer events by numeric sequence. A `power_on` starts a new segment. The initial segment (before the first known `power_on`) uses zero offset. Each later segment must have a check to be resolvable. Offset is `epoch(true_time) - epoch(clock)` for a check in the same segment. Apply it to arrivals both earlier and later than that check. The clock runs at the correct rate; no drift interpolation. Check evidence cannot cross segment boundaries. Multiple equal offsets are harmless; inconsistent checks in one post-reset segment mark it unresolved (decision D04). If a late reset or check arrives, recompute; no event is physically rewritten.

```text
resolveTimer(events):
  sort by seq ascending
  partition at each power_on (including the power_on in the new segment)
  for each segment:
    if initial: offset = 0
    else if no checks or conflicting check offsets: offset = unresolved
    else: offset = check.true_time - check.clock
    for each arrival in segment:
      yield raw arrival, corrected_time = clock + offset or unresolved
```

No sequence-gap blocking: the protocol does not promise contiguous numbers. Results are provisional while facts may still arrive. For example, a reset at sequence 20 delivered later may invalidate an arrival initially interpreted in the initial segment. Do not guess clock offsets from HTTP reception time. Corrected timestamps must remain representable instants.

Example: `power_on` seq 10 clock `1970-01-01T00:00:00Z`; arrival seq 11 clock `1970-01-01T00:15:00Z`; check seq 12 clock `1970-01-01T00:30:00Z`, true time `2026-06-01T10:00:00Z`. The arrival resolves to `2026-06-01T09:45:00Z`, regardless of HTTP delivery order.

## Race result calculation

For the requested race, use the exact registered ring and its registered loft. Ignore unregistered rings and arrivals from other race IDs. Exclude unresolved, at-release, and pre-release arrivals. For each registered ring choose the minimum corrected timestamp strictly after release across all applicable timer events. The protocol supplies no timer-to-loft mapping; the registered loft determines the distance. Do not infer a mapping from names or simulator data.

```text
for each eligible arrival:
  best[ring] = min(best[ring], corrected_time)
for each registered entry with a best timestamp:
  flight_ms = best[ring] - release_at
  speed = distance_m * 60000 / flight_ms
sort by raw speed descending; tie-break by ring ascending (stable code-point comparison)
map to { ring: entry.ring, speed_m_per_min: round(speed, 2) }
```

Exclude zero or negative durations to avoid infinite speed. Sort by unrounded speed; round only for serialization. If an earlier corrected arrival becomes resolvable later, it replaces the later arrival in the calculation. No permanent race results are materialized.

## Ring replacement and season analytics

The brief states rings are not replaced during a race and registration records the ring used in that race. Therefore the race result joins exact ring values only. A replacement establishes a relationship across races; it has no timestamp and may arrive late or never. Do not use receive time to assign a replacement to a race, invent a date, or rewrite historical registered rings.

For optional season reliability: represent `old_ring -> new_ring` as a directed graph. Deduplicate identical edges. For nonbranching, noncyclic chains with unique predecessors and successors, use the chain root as a display identity; include all observed aliases. Recompute after late replacement events. A component containing a cycle, branch, merge or evidence of multiple aliases registered in the same race is ambiguous: keep its rings separate, flag it, and avoid falsely merging identities. Unrelated rings remain separate. Count distinct entered races and races with valid arrivals; show sample size and indicate unresolved clocks/open races. Use all stored races as the season (no season ID or race closure event). Never label every missing arrival a confirmed lost pigeon.

## Simulator contract

Each simulator run completes ten races and exits after the tenth race’s final acknowledgement. The live simulator generates a new namespaced race and timer identities for every flight, including after process restart. Assign timer sequences before selecting delivery order. Include pre-release scans, repeat visits, unregistered rings and a delayed check. Space deliveries so the dashboard can show intermediate standings. Retry the identical body on network failures, timeouts, HTTP 408, 429 or 5xx with bounded backoff. After a successful response advance to the next event. Explicit test fixtures remain deterministic and can be replayed on demand. All simulator writes use the public HTTP API.
