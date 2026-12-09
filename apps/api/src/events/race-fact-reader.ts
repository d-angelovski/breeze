import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type { DataSource } from "typeorm";
import type { RaceRegistration } from "../races/rank-race";
import type { TimerFact } from "../timers/resolve-timer-clocks";

export interface RaceSnapshot extends RaceRegistration {
  entries: { ring: string; loftId: string; distanceM: string }[];
  facts: TimerFact[];
}

@Injectable()
export class RaceFactReader {
  constructor(@InjectDataSource() private readonly database: DataSource) {}

  async snapshot(raceId: string): Promise<RaceSnapshot | undefined> {
    const [race] = await this.readSnapshots(raceId);
    return race;
  }

  allRaces(): Promise<RaceSnapshot[]> {
    return this.readSnapshots();
  }

  // One statement keeps registrations, arrivals and clock evidence in the same
  // PostgreSQL snapshot, including when a timer participates in multiple races.
  private readSnapshots(raceId?: string): Promise<RaceSnapshot[]> {
    return this.database.query<RaceSnapshot[]>(
      `
      SELECT r.race_id AS "raceId", r.release_at::text AS "releaseMs", s.entries, s.facts
      FROM races r
      CROSS JOIN LATERAL (
        WITH entries AS (
          SELECT e.ring, e.loft_id AS "loftId", r.distances_m ->> e.loft_id AS "distanceM"
          FROM jsonb_to_recordset(r.entries) AS e(ring text, loft_id text)
        ), arrivals AS (
          SELECT t.* FROM timer_events t JOIN entries e ON e.ring = t.ring
          WHERE t.type = 'arrival' AND t.race_id = r.race_id
        ), timeline AS (
          SELECT * FROM arrivals
          UNION ALL
          SELECT t.* FROM timer_events t
          WHERE t.type IN ('power_on', 'clock_check')
            AND t.timer_id IN (SELECT timer_id FROM arrivals)
        ), facts AS (
          SELECT type, timer_id AS "timerId", seq, clock::text AS "clockMs",
                 true_time::text AS "trueTimeMs", race_id AS "raceId", ring
          FROM timeline
        )
        SELECT COALESCE((SELECT jsonb_agg(e) FROM entries e), '[]'::jsonb) AS entries,
               COALESCE((SELECT jsonb_agg(f) FROM facts f), '[]'::jsonb) AS facts
      ) s
      ${raceId === undefined ? "" : "WHERE r.race_id = $1"}
      ORDER BY r.release_at DESC, r.race_id COLLATE "C"
    `,
      raceId === undefined ? [] : [raceId],
    );
  }
}
