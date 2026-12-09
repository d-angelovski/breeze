import { randomInt, randomUUID } from "node:crypto";
import type { WireEvent } from "@breeze/protocol";

const minute = 60_000;

// Send an accelerated delivery of a flight whose event times are already in the past.
export function buildScenario(
  id: string = randomUUID(),
  releaseMs = Date.now() - 90 * minute,
  drawMinutes: (min: number, max: number) => number = randomInt,
): { raceId: string; events: WireEvent[] } {
  const raceId = `sim-live-${id}`;
  const north = `${raceId}-north`;
  const east = `${raceId}-east`;
  const ash = drawMinutes(40, 61);
  const fern = drawMinutes(55, 76);
  const resetAt = 10;
  const utc = (minutes: number) =>
    new Date(releaseMs + minutes * minute).toISOString();
  const resetClock = (minutes: number) =>
    new Date((minutes - resetAt) * minute).toISOString();
  function arrival(
    timer_id: string,
    seq: number,
    ring: string,
    clock: string,
  ): WireEvent {
    return { type: "arrival", timer_id, seq, race_id: raceId, ring, clock };
  }

  return {
    raceId,
    events: [
      {
        type: "race",
        race_id: raceId,
        release_at: utc(0),
        entries: [
          { ring: "sim-ash", loft_id: "sim-north" },
          { ring: "sim-fern", loft_id: "sim-east" },
          { ring: "sim-oak", loft_id: "sim-east" },
          { ring: "sim-ivy", loft_id: "sim-north" },
        ],
        distances_m: { "sim-north": 60000, "sim-east": 90000 },
      },
      arrival(east, 1, "sim-fern", utc(fern)),
      { type: "power_on", timer_id: north, seq: 2, clock: resetClock(resetAt) },
      arrival(north, 3, "sim-ash", resetClock(ash)),
      arrival(east, 2, "sim-oak", utc(fern + drawMinutes(2, 10))),
      arrival(east, 3, "sim-visitor", utc(fern + 10)),
      arrival(east, 4, "sim-fern", utc(fern + 11)),
      // A buffered pre-release scan arrives late, but retains its original sequence.
      arrival(north, 1, "sim-ash", utc(-1)),
      {
        type: "clock_check",
        timer_id: north,
        seq: 4,
        clock: resetClock(ash + 1),
        true_time: utc(ash + 1),
      },
      arrival(north, 5, "sim-ivy", resetClock(ash + drawMinutes(2, 12))),
    ],
  };
}
