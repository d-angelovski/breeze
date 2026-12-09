import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { DataSource } from "typeorm";
import { AppModule } from "../src/app.module";

const instant = "1970-01-01T00:00:00.0005Z";
const arrival = {
  type: "arrival",
  timer_id: "T",
  seq: -2,
  race_id: "R",
  ring: "A",
  clock: instant,
};
const race = {
  type: "race",
  race_id: "R",
  release_at: "1969-12-31T23:59:59.9996Z",
  entries: [
    { ring: "B", loft_id: "L2" },
    { ring: "A", loft_id: "L1" },
  ],
  distances_m: { L1: 60000, L2: 90000 },
};

describe("POST /events with PostgreSQL", () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL ?? "").pathname !== "/breeze_e2e") {
      throw new Error(
        "Run the suite on the isolated breeze_e2e database via pnpm test:e2e",
      );
    }
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
    db = app.get(DataSource);
  });
  afterAll(async () => {
    await app?.close();
  });

  function post(body: object) {
    return request(app.getHttpServer()).post("/events").send(body);
  }
  function counts() {
    return db.query(`SELECT (SELECT count(*)::int FROM races) AS races,
      (SELECT count(*)::int FROM timer_events) AS timers,
      (SELECT count(*)::int FROM ring_replacements) AS replacements`);
  }

  it("commits all five types out of order and accepts semantic retries without changing the stored rows", async () => {
    const check = {
      type: "clock_check",
      timer_id: "T",
      seq: 0,
      clock: instant,
      true_time: "1970-01-01T00:00:02Z",
    };
    const reset = {
      type: "power_on",
      timer_id: "T",
      seq: -3,
      clock: "1969-12-31T23:59:59Z",
    };
    const replacement = {
      type: "ring_replaced",
      old_ring: "A",
      new_ring: "A2",
    };
    for (const event of [arrival, check, replacement, reset, race]) {
      await post(event).expect(204).expect("");
    }
    const rows = () =>
      db.query(`SELECT timer_id, seq, type, clock, race_id, ring, true_time,
      received_at::text, xmin::text AS inserting_transaction FROM timer_events WHERE timer_id = 'T' ORDER BY seq`);
    const before = await rows();
    expect(before).toMatchObject([
      { type: "power_on", seq: "-3", clock: "-1000" },
      { type: "arrival", seq: "-2", clock: "0.5", race_id: "R", ring: "A" },
      { type: "clock_check", seq: "0", true_time: "2000" },
    ]);
    expect(
      await db.query("SELECT release_at FROM races WHERE race_id = 'R'"),
    ).toEqual([{ release_at: "-0.4" }]);
    for (const event of [
      replacement,
      reset,
      check,
      { ...arrival, clock: "1970-01-01T00:00:00.000500+00:00" },
      {
        ...race,
        entries: [...race.entries].reverse(),
        distances_m: { L2: 90000, L1: 60000 },
        note: "retry",
      },
    ]) {
      await post(event).expect(204).expect("");
    }
    expect(await rows()).toEqual(before);
    expect(
      await db.query(
        "SELECT new_ring FROM ring_replacements WHERE old_ring='A'",
      ),
    ).toEqual([{ new_ring: "A2" }]);
    expect(
      await db.query("SELECT entries FROM races WHERE race_id='R'"),
    ).toEqual([
      {
        entries: [
          { ring: "A", loft_id: "L1" },
          { ring: "B", loft_id: "L2" },
        ],
      },
    ]);
  });

  it("acknowledges concurrent copies of each natural identity exactly once in storage", async () => {
    const events = [
      { ...arrival, timer_id: "concurrent" },
      { ...race, race_id: "concurrent" },
      { type: "ring_replaced", old_ring: "X", new_ring: "Y" },
    ];
    await Promise.all(
      events.flatMap((event) =>
        Array.from({ length: 12 }, () => post(event).expect(204)),
      ),
    );
    const result = await db.query(`SELECT
      (SELECT count(*)::int FROM timer_events WHERE timer_id='concurrent' AND seq=-2) AS timers,
      (SELECT count(*)::int FROM races WHERE race_id='concurrent') AS races,
      (SELECT count(*)::int FROM ring_replacements WHERE old_ring='X' AND new_ring='Y') AS replacements`);
    expect(result).toEqual([{ timers: 1, races: 1, replacements: 1 }]);
  });

  it("returns 409 on conflicting race, timer payload or timer type and preserves the original content", async () => {
    const original = { ...arrival, timer_id: "conflict" };
    const registration = { ...race, race_id: "conflict" };
    await post(original).expect(204);
    await post(registration).expect(204);
    await post({ ...original, clock: "1970-01-01T00:00:00.0006Z" }).expect(409);
    await post({ ...original, type: "power_on" }).expect(409);
    await post({ ...registration, distances_m: { L1: 1, L2: 90000 } }).expect(
      409,
    );
    await post({ ...registration, entries: [race.entries[0]] }).expect(409);
    expect(
      await db.query(
        "SELECT type, clock, ring FROM timer_events WHERE timer_id='conflict'",
      ),
    ).toEqual([{ type: "arrival", clock: "0.5", ring: "A" }]);
    expect(
      await db.query(
        "SELECT entries, distances_m FROM races WHERE race_id='conflict'",
      ),
    ).toEqual([
      {
        entries: expect.arrayContaining(registration.entries),
        distances_m: registration.distances_m,
      },
    ]);
    await post(original).expect(204);
    await post(registration).expect(204);
  });

  it("commits one of two competing payloads and rejects the losing payload on later retries", async () => {
    const first = { ...arrival, timer_id: "competing" };
    const second = { ...first, ring: "B" };
    const pair = await Promise.all([post(first), post(second)]);
    expect(pair.map((response) => response.status).sort()).toEqual([204, 409]);
    const firstWon = pair[0].status === 204;
    await post(firstWon ? first : second).expect(204);
    await post(firstWon ? second : first).expect(409);
    expect(
      await db.query(
        "SELECT ring FROM timer_events WHERE timer_id='competing'",
      ),
    ).toEqual([{ ring: firstWon ? "A" : "B" }]);
    await post({ ...first, timer_id: "independent" }).expect(204);
  });

  it("returns 400 for malformed JSON and invalid events without appending any facts", async () => {
    const before = await counts();
    for (const event of [
      [],
      { ...arrival, type: "visit" },
      { ...arrival, seq: 1.5 },
      { ...arrival, clock: "invalid" },
      { type: "ring_replaced", old_ring: "missing-new-ring" },
      { ...race, entries: [...race.entries, ...race.entries] },
      { ...race, distances_m: { L1: 60000 } },
    ]) {
      await post(event).expect(400);
    }
    await request(app.getHttpServer())
      .post("/events")
      .type("json")
      .send("{")
      .expect(400);
    expect(await counts()).toEqual(before);
  });

  it("returns 500 for a failed commit, leaves no fact, and accepts a subsequent retry", async () => {
    const event = {
      type: "ring_replaced",
      old_ring: "failed-commit",
      new_ring: "replacement",
    };
    await db.query(`CREATE FUNCTION reject_test_commit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'forced test commit failure'; END $$`);
    try {
      await db.query(`CREATE CONSTRAINT TRIGGER reject_test_commit AFTER INSERT ON ring_replacements
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.old_ring = 'failed-commit')
        EXECUTE FUNCTION reject_test_commit()`);
      await post(event).expect(500);
      expect(
        await db.query(
          "SELECT 1 FROM ring_replacements WHERE old_ring='failed-commit'",
        ),
      ).toEqual([]);
    } finally {
      await db.query(
        "DROP TRIGGER IF EXISTS reject_test_commit ON ring_replacements",
      );
      await db.query("DROP FUNCTION reject_test_commit()");
    }
    await post(event).expect(204);
    expect(
      await db.query(
        "SELECT new_ring FROM ring_replacements WHERE old_ring='failed-commit'",
      ),
    ).toEqual([{ new_ring: "replacement" }]);
  });
});
