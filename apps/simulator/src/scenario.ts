import type { WireEvent } from "@breeze/protocol";

export const raceId = "sim-june-opener";

export function buildScenario(): WireEvent[] {
  const ash = { ring: "sim-ash", loft_id: "sim-north" };
  const fern = { ring: "sim-fern", loft_id: "sim-east" };
  const race: WireEvent = {
    type: "race",
    race_id: raceId,
    release_at: "2026-06-01T09:00:00Z",
    entries: [ash, fern],
    distances_m: { [ash.loft_id]: 60000, [fern.loft_id]: 90000 },
  };

  // Assign each identity on its timer's timeline before choosing delivery order.
  const north = { timer_id: "sim-north-timer" };
  const scanAsh = {
    type: "arrival",
    ...north,
    race_id: raceId,
    ring: ash.ring,
  } as const;
  const beforeRelease = { ...scanAsh, seq: 1, clock: "2026-06-01T08:55:00Z" };
  const reset: WireEvent = {
    type: "power_on",
    ...north,
    seq: 2,
    clock: "1970-01-01T00:00:00Z",
  };
  const firstVisit = { ...scanAsh, seq: 3, clock: "1970-01-01T00:15:00Z" };
  const repeatVisit = { ...scanAsh, seq: 4, clock: "1970-01-01T00:20:00Z" };
  const check: WireEvent = {
    type: "clock_check",
    ...north,
    seq: 5,
    clock: "1970-01-01T00:30:00Z",
    true_time: "2026-06-01T10:00:00Z",
  };

  const east = {
    type: "arrival",
    timer_id: "sim-east-timer",
    race_id: raceId,
  } as const;
  const fernVisit = {
    ...east,
    seq: 1,
    ring: fern.ring,
    clock: "2026-06-01T10:15:00Z",
  };
  const visitor = {
    ...east,
    seq: 2,
    ring: "sim-visitor",
    clock: "2026-06-01T10:16:00Z",
  };
  const replacement: WireEvent = {
    type: "ring_replaced",
    old_ring: "sim-ash-old",
    new_ring: ash.ring,
  };

  return [
    repeatVisit,
    race,
    visitor,
    beforeRelease,
    reset,
    firstVisit,
    fernVisit,
    firstVisit,
    replacement,
    check,
  ];
}
