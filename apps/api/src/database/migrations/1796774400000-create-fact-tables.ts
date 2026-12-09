import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateFactTables1796774400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE races (
        race_id text PRIMARY KEY,
        release_at numeric NOT NULL,
        entries jsonb NOT NULL CHECK (jsonb_typeof(entries) = 'array'),
        distances_m jsonb NOT NULL CHECK (jsonb_typeof(distances_m) = 'object'),
        received_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    // An arrival may reach the club before its race registration.
    await queryRunner.query(`
      CREATE TABLE timer_events (
        timer_id text NOT NULL,
        seq bigint NOT NULL,
        type text NOT NULL,
        clock numeric NOT NULL,
        race_id text,
        ring text,
        true_time numeric,
        received_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (timer_id, seq),
        CONSTRAINT timer_events_payload CHECK (
          (type = 'arrival' AND race_id IS NOT NULL AND ring IS NOT NULL AND true_time IS NULL)
          OR (type = 'power_on' AND race_id IS NULL AND ring IS NULL AND true_time IS NULL)
          OR (type = 'clock_check' AND race_id IS NULL AND ring IS NULL AND true_time IS NOT NULL)
        )
      )
    `);
    await queryRunner.query(`
      CREATE INDEX timer_events_arrival_race_idx ON timer_events (race_id) WHERE type = 'arrival'
    `);
    await queryRunner.query(`
      CREATE TABLE ring_replacements (
        old_ring text NOT NULL,
        new_ring text NOT NULL,
        received_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (old_ring, new_ring)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("DROP TABLE ring_replacements");
    await queryRunner.query("DROP TABLE timer_events");
    await queryRunner.query("DROP TABLE races");
  }
}
