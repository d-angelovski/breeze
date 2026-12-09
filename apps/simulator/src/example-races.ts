import type { WireEvent } from "@breeze/protocol";

interface ExampleRace {
  id: string;
  events: WireEvent[];
}

function arrival(
  race_id: string,
  loft: string,
  seq: number,
  ring: string,
  clock: string,
): WireEvent {
  return {
    type: "arrival",
    race_id,
    timer_id: `${race_id}-${loft}`,
    seq,
    ring,
    clock,
  };
}

function photoFinish(): ExampleRace {
  const id = "sim-photo-finish";
  // Wren is five milliseconds faster. Ash and Fern tie exactly.
  return {
    id,
    events: [
      {
        type: "race",
        race_id: id,
        release_at: "2026-06-07T09:00:00Z",
        entries: [
          { ring: "sim-fern", loft_id: "sim-east" },
          { ring: "sim-wren", loft_id: "sim-east" },
          { ring: "sim-ash", loft_id: "sim-north" },
        ],
        distances_m: { "sim-east": 60000, "sim-north": 60000 },
      },
      arrival(id, "east", 2, "sim-fern", "2026-06-07T10:00:00Z"),
      arrival(id, "north", 1, "sim-ash", "2026-06-07T10:00:00Z"),
      arrival(id, "east", 1, "sim-wren", "2026-06-07T09:59:59.995Z"),
    ],
  };
}

function clockDispute(): ExampleRace {
  const id = "sim-clock-dispute";
  const timer_id = `${id}-north`;
  return {
    id,
    events: [
      {
        type: "race",
        race_id: id,
        release_at: "2026-06-14T09:00:00Z",
        entries: [
          { ring: "sim-ash", loft_id: "sim-north" },
          { ring: "sim-ivy", loft_id: "sim-north" },
          { ring: "sim-fern", loft_id: "sim-east" },
          { ring: "sim-wren", loft_id: "sim-east" },
        ],
        distances_m: { "sim-north": 60000, "sim-east": 90000 },
      },
      { type: "power_on", timer_id, seq: 1, clock: "1970-01-01T00:00:00Z" },
      arrival(id, "north", 2, "sim-ash", "1970-01-01T00:20:00Z"),
      {
        type: "clock_check",
        timer_id,
        seq: 3,
        clock: "1970-01-01T00:30:00Z",
        true_time: "2026-06-14T09:50:00Z",
      },
      { type: "power_on", timer_id, seq: 5, clock: "1970-01-01T00:00:00Z" },
      arrival(id, "north", 6, "sim-ivy", "1970-01-01T00:05:00Z"),
      {
        type: "clock_check",
        timer_id,
        seq: 7,
        clock: "1970-01-01T00:10:00Z",
        true_time: "2026-06-14T10:05:00Z",
      },
      arrival(id, "east", 1, "sim-fern", "2026-06-14T10:15:00Z"),
      // A late check disagrees by one minute in the first reset segment only.
      {
        type: "clock_check",
        timer_id,
        seq: 4,
        clock: "1970-01-01T00:40:00Z",
        true_time: "2026-06-14T10:01:00Z",
      },
    ],
  };
}

function midnightFlight(): ExampleRace {
  const id = "sim-midnight-flight";
  const firstReturn = arrival(
    id,
    "north",
    3,
    "sim-slate",
    "2026-06-21T00:25:00Z",
  );
  return {
    id,
    events: [
      arrival(id, "north", 4, "sim-slate", "2026-06-21T00:50:00Z"),
      arrival(id, "east", 1, "sim-visitor", "2026-06-20T23:46:00Z"),
      arrival(id, "east", 2, "sim-lark", "2026-06-21T00:45:00Z"),
      arrival(id, "north", 1, "sim-slate", "2026-06-20T23:43:00Z"),
      arrival(id, "north", 2, "sim-slate", "2026-06-20T23:45:00Z"),
      firstReturn,
      firstReturn,
      {
        type: "race",
        race_id: id,
        release_at: "2026-06-20T23:45:00Z",
        entries: [
          { ring: "sim-slate", loft_id: "sim-north" },
          { ring: "sim-lark", loft_id: "sim-east" },
          { ring: "sim-ivy", loft_id: "sim-north" },
        ],
        distances_m: { "sim-north": 50000, "sim-east": 90000 },
      },
    ],
  };
}

export const exampleRaces = {
  photoFinish: photoFinish(),
  clockDispute: clockDispute(),
  midnightFlight: midnightFlight(),
};
