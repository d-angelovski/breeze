import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { DataSource } from "typeorm";
import { exampleRaces } from "../../simulator/src/example-races";
import { AppModule } from "../src/app.module";

const release = "2026-06-01T09:00:00Z";
const firstLoft = { ring: "A", loft_id: "L1" };
const secondLoft = { ring: "B", loft_id: "L2" };
function registration(id: string, entries = [firstLoft, secondLoft]) {
  return {
    type: "race",
    race_id: id,
    release_at: release,
    entries,
    distances_m: { L1: 60000, L2: 90000 },
  };
}
function scan(
  race_id: string,
  seq: number,
  ring: string,
  clock: string,
  timer_id = race_id,
) {
  return { type: "arrival", race_id, seq, ring, clock, timer_id };
}

function shuffled<T>(events: readonly T[], seed: number): T[] {
  // Insert each event at a reproducible pseudo-random position, including the end.
  const result: T[] = [];
  let state = seed;
  for (const event of events) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const position = Math.floor((state / 2 ** 32) * (result.length + 1));
    result.splice(position, 0, event);
  }
  return result;
}

describe("GET /races/:race_id/results with PostgreSQL", () => {
  let app: INestApplication;
  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL ?? "").pathname !== "/breeze_e2e")
      throw new Error("Use pnpm test:e2e with the isolated database");
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });

  async function post(...events: object[]): Promise<void> {
    for (const event of events)
      await request(app.getHttpServer())
        .post("/events")
        .send(event)
        .expect(204);
  }
  function get(id: string) {
    return request(app.getHttpServer()).get(
      `/races/${encodeURIComponent(id)}/results`,
    );
  }

  async function expectExample(
    id: string,
    registered: number,
    unresolved: number,
    standings: { ring: string; loft: string; speed: string }[],
  ) {
    await get(id).expect(
      200,
      standings.map(({ ring, speed }) => ({
        ring,
        speed_m_per_min: Number(speed),
      })),
    );
    const dashboard = await request(app.getHttpServer())
      .get("/dashboard/data")
      .expect(200);
    expect(dashboard.body.races).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id, registered, unresolved, standings }),
      ]),
    );
  }

  it("puts a five-millisecond winner ahead of an exact tie when all three displayed speeds match", async () => {
    const { id, events } = exampleRaces.photoFinish;
    await post(...events);
    await expectExample(id, 3, 0, [
      { ring: "sim-wren", loft: "sim-east", speed: "1000.00" },
      { ring: "sim-ash", loft: "sim-north", speed: "1000.00" },
      { ring: "sim-fern", loft: "sim-east", speed: "1000.00" },
    ]);
  });

  it("withdraws the provisional leader on a conflicting clock check but keeps the next reset segment and the other timer ranked", async () => {
    const { id, events } = exampleRaces.clockDispute;
    await post(...events.slice(0, -1));
    const unaffected = [
      { ring: "sim-fern", loft: "sim-east", speed: "1200.00" },
      { ring: "sim-ivy", loft: "sim-north", speed: "1000.00" },
    ];
    await expectExample(id, 4, 0, [
      { ring: "sim-ash", loft: "sim-north", speed: "1500.00" },
      ...unaffected,
    ]);
    await post(...events.slice(-1));
    await expectExample(id, 4, 1, unaffected);
  });

  it("ranks next-day returns after a late registration and preserves the standings on a full replay", async () => {
    const { id, events } = exampleRaces.midnightFlight;
    await post(...events.slice(0, -1));
    await get(id).expect(404);
    await post(...events.slice(-1));
    const standings = [
      { ring: "sim-lark", loft: "sim-east", speed: "1500.00" },
      { ring: "sim-slate", loft: "sim-north", speed: "1250.00" },
    ];
    await expectExample(id, 3, 0, standings);
    await post(...events);
    await expectExample(id, 3, 0, standings);
  });

  it("updates dashboard standings, unresolved arrivals and cross-race loft returns after a late check", async () => {
    const id = "dashboard-reset";
    const other = "dashboard-second";
    const loft = "dashboard-loft";
    const race = (raceId: string) => ({
      ...registration(raceId, [{ ring: "A", loft_id: loft }]),
      distances_m: { [loft]: 60000 },
    });
    await post(
      race(id),
      race(other),
      { type: "power_on", timer_id: id, seq: 1, clock: "1970-01-01T00:00:00Z" },
      scan(id, 2, "A", "1970-01-01T00:15:00Z"),
      scan(id, 3, "visitor", "1970-01-01T00:20:00Z"),
    );
    const overview = async () =>
      (
        await request(app.getHttpServer())
          .get("/dashboard/data")
          .expect("Cache-Control", "no-store")
          .expect(200)
      ).body;
    const before = await overview();
    expect(before.races).toContainEqual({
      id,
      releaseMs: String(Date.parse(release)),
      registered: 1,
      unresolved: 1,
      standings: [],
    });
    expect(before.lofts).toContainEqual({ loft, returned: 0, registered: 2 });
    await post({
      type: "clock_check",
      timer_id: id,
      seq: 4,
      clock: "1970-01-01T00:30:00Z",
      true_time: "2026-06-01T10:00:00Z",
    });
    const after = await overview();
    expect(after.races).toContainEqual({
      id,
      releaseMs: String(Date.parse(release)),
      registered: 1,
      unresolved: 0,
      standings: [{ ring: "A", loft, speed: "1333.33" }],
    });
    expect(after.lofts).toContainEqual({ loft, returned: 1, registered: 2 });
  });

  it("distinguishes a missing race from an empty race and ignores unregistered arrivals", async () => {
    const id = "standings-empty";
    await get(id).expect(404);
    await post(registration(id));
    await get(id).expect(200, []);
    await post(scan(id, 1, "unregistered", "2026-06-01T09:01:00Z"));
    await get(id).expect(200, []);
  });

  it("returns the exact basic fixture after registration arrives last", async () => {
    const id = "standings-basic";
    await post(
      scan(id, 5, "A", "2026-06-01T10:30:00Z"),
      scan(id, 4, "B", "2026-06-01T10:15:00Z"),
      scan(id, 3, "A", "2026-06-01T10:00:00Z"),
      scan(id, 2, "A", release),
      scan(id, 1, "A", "2026-06-01T08:59:00Z"),
      registration(id),
    );
    await get(id).expect(200, [
      { ring: "B", speed_m_per_min: 1200 },
      { ring: "A", speed_m_per_min: 1000 },
    ]);
  });

  const orders = [
    "original",
    "reverse",
    ...Array.from({ length: 20 }, (_, i) => i + 1),
  ] as const;
  it.each(orders)(
    "preserves the complete standings with duplicate events in delivery order %s",
    async (order) => {
      // Each order starts with fresh race, timer and replacement identities.
      const id = `permutation-${order}`;
      const north = `${id}-north`;
      const east = `${id}-east`;
      const oldRing = `${id}-old-A`;
      const race = registration(id);
      const first = scan(id, -2, "A", "1970-01-01T00:15:00Z", north);
      const events = [
        race,
        {
          type: "power_on",
          timer_id: north,
          seq: -3,
          clock: "1970-01-01T00:00:00Z",
        },
        first,
        scan(id, -1, "A", "1970-01-01T00:25:00Z", north),
        scan(id, -3, oldRing, "2026-06-01T09:01:00Z", east),
        scan(id, -2, "B", "2026-06-01T10:15:00Z", east),
        { type: "ring_replaced", old_ring: oldRing, new_ring: "A" },
        first,
        race,
        {
          type: "clock_check",
          timer_id: north,
          seq: 0,
          clock: "1970-01-01T00:30:00Z",
          true_time: "2026-06-01T10:00:00Z",
        },
        {
          type: "power_on",
          timer_id: north,
          seq: 10,
          clock: "1970-01-01T00:00:00Z",
        },
        scan(id, 11, "A", "1970-01-01T00:01:00Z", north),
      ];
      let delivery = events;
      if (typeof order === "number") {
        delivery = shuffled(events, order);
      } else if (order === "reverse") {
        delivery = [...events].reverse();
      }
      await post(...delivery);
      // A flies 60,000 m in 45 minutes, B flies 90,000 m in 75 minutes.
      await get(id).expect(200, [
        { ring: "A", speed_m_per_min: 1333.33 },
        { ring: "B", speed_m_per_min: 1200 },
      ]);
    },
  );

  it("omits A until the delayed check resolves its only arrival on the next GET", async () => {
    const id = "standings-unresolved";
    await post(
      registration(id),
      {
        type: "power_on",
        timer_id: id,
        seq: 10,
        clock: "1970-01-01T00:00:00Z",
      },
      scan(id, 11, "A", "1970-01-01T00:15:00Z"),
    );
    await get(id).expect(200, []);
    await post({
      type: "clock_check",
      timer_id: id,
      seq: 12,
      clock: "1970-01-01T00:30:00Z",
      true_time: "2026-06-01T10:00:00Z",
    });
    await get(id).expect(200, [{ ring: "A", speed_m_per_min: 1333.33 }]);
  });

  it("recomputes the earliest return when a late clock check resolves a faster arrival on another timer", async () => {
    const id = "standings-late",
      timer_id = "late-reset";
    await post(
      registration(id),
      scan(id, 1, "A", "2026-06-01T10:00:00Z"),
      { type: "power_on", timer_id, seq: -3, clock: "1970-01-01T00:00:00Z" },
      scan(id, -2, "A", "1970-01-01T00:15:00Z", timer_id),
    );
    await get(id).expect(200, [{ ring: "A", speed_m_per_min: 1000 }]);
    await post({
      type: "clock_check",
      timer_id,
      seq: 0,
      clock: "1970-01-01T00:30:00Z",
      true_time: "2026-06-01T10:00:00Z",
    });
    await get(id).expect(200, [{ ring: "A", speed_m_per_min: 1333.33 }]);
  });

  it("sees a clock check and another finisher together once their PostgreSQL transaction commits", async () => {
    const id = "standings-snapshot",
      epoch = "1970-01-01T00:00:00Z";
    await post(
      { ...registration(id), release_at: epoch },
      { type: "power_on", timer_id: id, seq: 1, clock: epoch },
      scan(id, 2, "A", epoch),
    );
    await app.get(DataSource).transaction(async (manager) => {
      await manager.query(
        `INSERT INTO timer_events (timer_id,seq,type,clock,true_time)
        VALUES ($1,3,'clock_check',0,3600000)`,
        [id],
      );
      await manager.query(
        `INSERT INTO timer_events (timer_id,seq,type,clock,race_id,ring)
        VALUES ($1,1,'arrival',4500000,$2,'B')`,
        [`${id}-B`, id],
      );
      await get(id).expect(200, []);
    });
    await get(id).expect(200, [
      { ring: "B", speed_m_per_min: 1200 },
      { ring: "A", speed_m_per_min: 1000 },
    ]);
  });

  it("isolates shared rings and timers by race and preserves the registered ring after a late replacement", async () => {
    const r1 = "standings-R1",
      r2 = "standings-R2",
      r3 = "standings-R3",
      timer = "shared-standings";
    await post(
      registration(r1, [{ ...firstLoft, ring: "shared-old" }]),
      registration(r2, [{ ...firstLoft, ring: "shared-old" }]),
      registration(r3, [{ ...firstLoft, ring: "shared-new" }]),
      scan(r1, 1, "shared-old", "2026-06-01T10:00:00Z", timer),
      scan(r2, 2, "shared-old", "2026-06-01T09:30:00Z", timer),
      scan(r1, 3, "shared-new", "2026-06-01T09:05:00Z", timer),
      scan(r3, 4, "shared-new", "2026-06-01T10:00:00Z", timer),
      { type: "ring_replaced", old_ring: "shared-old", new_ring: "shared-new" },
    );
    await get(r1).expect(200, [{ ring: "shared-old", speed_m_per_min: 1000 }]);
    await get(r2).expect(200, [{ ring: "shared-old", speed_m_per_min: 2000 }]);
    await get(r3).expect(200, [{ ring: "shared-new", speed_m_per_min: 1000 }]);
  });

  it("keeps sub-millisecond returns strictly after release", async () => {
    const id = "standings-fractions",
      release_at = "2026-06-01T09:00:00.000400Z";
    await post(
      { ...registration(id, [firstLoft]), release_at, distances_m: { L1: 1 } },
      scan(id, 1, "A", release_at),
    );
    await get(id).expect(200, []);
    await post(scan(id, 2, "A", "2026-06-01T09:00:00.0005Z"));
    await get(id).expect(200, [{ ring: "A", speed_m_per_min: 600000 }]);
    await post(scan(id, 2, "A", "2026-06-01T09:00:00.000500Z"));
    await request(app.getHttpServer())
      .post("/events")
      .send(scan(id, 2, "A", "2026-06-01T09:00:00.0006Z"))
      .expect(409);
    await get(id).expect(200, [{ ring: "A", speed_m_per_min: 600000 }]);
  });

  it("sorts raw speeds before rounding and breaks exact ties by ring", async () => {
    const id = "standings-order",
      time = "2026-06-01T09:01:00Z";
    await post(
      {
        ...registration(id, [
          firstLoft,
          secondLoft,
          { ring: "C", loft_id: "L2" },
        ]),
        distances_m: { L1: 10, L2: 10.004 },
      },
      scan(id, 1, "A", time),
      scan(id, 2, "C", time),
      scan(id, 3, "B", time),
    );
    await get(id).expect(200, [
      { ring: "B", speed_m_per_min: 10 },
      { ring: "C", speed_m_per_min: 10 },
      { ring: "A", speed_m_per_min: 10 },
    ]);
  });
  it("serializes rounded speeds as exact JSON numbers even beyond binary64 precision", async () => {
    const id = "standings-large",
      ring = 'large-"A"';
    await post(
      {
        ...registration(id, [{ ...firstLoft, ring }]),
        distances_m: { L1: 9007199254740991 },
      },
      scan(id, 1, ring, "2026-06-01T09:00:40Z"),
    );
    await get(id)
      .expect("Content-Type", /application\/json/)
      .expect(
        200,
        `[{"ring":${JSON.stringify(ring)},"speed_m_per_min":13510798882111486.50}]`,
      );
  });
});
