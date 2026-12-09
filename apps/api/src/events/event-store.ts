import { sortedRaceEntries, type WireEvent } from "@breeze/protocol";
import type { EntityManager } from "typeorm";
import { epochMilliseconds } from "./epoch-milliseconds";

// A competing insert can commit while ON CONFLICT waits. The second statement
// gets a fresh READ COMMITTED snapshot and sees the committed, immutable fact.
async function insertOrMatch(
  manager: EntityManager,
  insert: string,
  match: string,
  values: unknown[],
): Promise<boolean> {
  const inserted = await manager.query<unknown[]>(insert, values);
  if (inserted.length > 0) return true;
  const existing = await manager.query<unknown[]>(match, values);
  return existing.length > 0;
}

export async function storeEvent(
  manager: EntityManager,
  event: WireEvent,
): Promise<boolean> {
  switch (event.type) {
    case "race":
      // Entry rings are unique after validation. Mutual JSONB containment
      // compares these registrations independent of array and object-key order.
      return insertOrMatch(
        manager,
        `INSERT INTO races (race_id, release_at, entries, distances_m)
         VALUES ($1, $2, $3, $4) ON CONFLICT (race_id) DO NOTHING RETURNING 1`,
        `SELECT 1 FROM races WHERE race_id = $1 AND release_at = $2
           AND entries @> $3::jsonb AND entries <@ $3::jsonb AND distances_m = $4::jsonb`,
        [
          event.race_id,
          epochMilliseconds(event.release_at),
          JSON.stringify(sortedRaceEntries(event.entries)),
          JSON.stringify(event.distances_m),
        ],
      );
    case "arrival":
    case "power_on":
    case "clock_check":
      return insertOrMatch(
        manager,
        `INSERT INTO timer_events (timer_id, seq, type, clock, race_id, ring, true_time)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (timer_id, seq) DO NOTHING RETURNING 1`,
        `SELECT 1 FROM timer_events WHERE timer_id = $1 AND seq = $2 AND type = $3 AND clock = $4
           AND race_id IS NOT DISTINCT FROM $5 AND ring IS NOT DISTINCT FROM $6
           AND true_time IS NOT DISTINCT FROM $7`,
        [
          event.timer_id,
          event.seq,
          event.type,
          epochMilliseconds(event.clock),
          event.type === "arrival" ? event.race_id : null,
          event.type === "arrival" ? event.ring : null,
          event.type === "clock_check"
            ? epochMilliseconds(event.true_time)
            : null,
        ],
      );
    case "ring_replaced":
      // The entire semantic payload is the primary key.
      await manager.query(
        `INSERT INTO ring_replacements (old_ring, new_ring) VALUES ($1, $2)
         ON CONFLICT (old_ring, new_ring) DO NOTHING`,
        [event.old_ring, event.new_ring],
      );
      return true;
  }
}
