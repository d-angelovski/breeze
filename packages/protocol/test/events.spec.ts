import { eventSchema, eventsEqual, raceSchema, type WireEvent } from "../src";

const clock = "2026-06-01T09:00:00Z";
const timer = { timer_id: "T", seq: -2, clock };
const a = { ring: "A", loft_id: "L1" };
const b = { ring: "B", loft_id: "L2" };
const race = {
  type: "race",
  race_id: "R",
  release_at: clock,
  entries: [b, a],
  distances_m: { L1: 60000, L2: 90000 },
} satisfies WireEvent;
const arrival = {
  type: "arrival",
  ...timer,
  race_id: "R",
  ring: "A",
} satisfies WireEvent;
const reset = { type: "power_on", ...timer } satisfies WireEvent;
const check = {
  type: "clock_check",
  ...timer,
  true_time: clock,
} satisfies WireEvent;
const replacement = {
  type: "ring_replaced",
  old_ring: "A",
  new_ring: "A2",
} satisfies WireEvent;

describe("event schema", () => {
  test.each([race, arrival, reset, check, replacement])(
    "parses a $type fact in isolation",
    (event) => {
      expect(eventSchema.parse(event)).toEqual(event);
    },
  );

  test.each([Number.MIN_SAFE_INTEGER, -1, 0, Number.MAX_SAFE_INTEGER])(
    "accepts signed safe sequence %s",
    (seq) => {
      expect(eventSchema.parse({ ...reset, seq })).toEqual({ ...reset, seq });
    },
  );

  test.each([
    1.5,
    Number.MIN_SAFE_INTEGER - 1,
    Number.MAX_SAFE_INTEGER + 1,
    "1",
  ])("rejects invalid sequence %s", (seq) => {
    expect(eventSchema.safeParse({ ...reset, seq }).success).toBe(false);
  });

  test.each([
    "2026-02-29T09:00:00Z",
    "2026-06-01T24:61:00Z",
    "2026-06-01T09:00:00",
    "2026-06-01T09:00:00+01:00",
    "2026-06-01T09:00:00.Z",
    "yesterday",
  ])("rejects malformed or non-UTC time %s", (value) => {
    expect(eventSchema.safeParse({ ...check, true_time: value }).success).toBe(
      false,
    );
  });

  test.each([
    ["unknown type", { ...reset, type: "reset" }],
    ["missing required ring", { ...arrival, ring: undefined }],
    ["empty timer ID", { ...reset, timer_id: "" }],
    [
      "duplicate ring across lofts",
      { ...race, entries: [a, { ...b, ring: "A" }] },
    ],
    ["missing loft distance", { ...race, distances_m: { L2: 90000 } }],
    ["array of distances", { ...race, entries: [], distances_m: [] }],
    ["zero distance", { ...race, distances_m: { L1: 0, L2: 1 } }],
    ["nonfinite distance", { ...race, distances_m: { L1: Infinity, L2: 1 } }],
  ])("rejects %s", (_, input) => {
    expect(eventSchema.safeParse(input).success).toBe(false);
  });

  test.each(["__proto__", "constructor", "toString"])(
    "treats loft %s as an opaque JSON key",
    (loft_id) => {
      const registration = { ...race, entries: [{ ...a, loft_id }] };
      const distances_m = Object.fromEntries([[loft_id, 123]]);
      expect(
        Object.entries(
          raceSchema.parse({ ...registration, distances_m }).distances_m,
        ),
      ).toEqual([[loft_id, 123]]);
      expect(
        eventSchema.safeParse({ ...registration, distances_m: {} }).success,
      ).toBe(false);
    },
  );
});

describe("semantic equality", () => {
  test("ignores entry order, map key order, additive fields and UTC spelling without mutating the input", () => {
    const retry = {
      distances_m: { L2: 90000, L1: 60000 },
      entries: [a, { ...b, colour: "blue" }],
      release_at: "2026-06-01T09:00:00.000+00:00",
      race_id: "R",
      type: "race",
      received_at: clock,
    };
    expect(eventsEqual(race, retry)).toBe(true);
    expect(race.entries).toEqual([b, a]);
  });

  test.each(["Z", "+00:00", "+0000", "+00", "-00:00"])(
    "retains fractional seconds with UTC suffix %s",
    (suffix) => {
      expect(
        eventsEqual(
          { ...check, true_time: "2000-02-29T23:59:59.0005Z" },
          { ...check, true_time: `2000-02-29T23:59:59.000500${suffix}` },
        ),
      ).toBe(true);
    },
  );

  test("treats numeric zero sequences as one identity", () => {
    expect(eventsEqual({ ...reset, seq: -0 }, { ...reset, seq: 0 })).toBe(true);
  });

  test.each([
    [
      "sub-millisecond clock",
      { ...arrival, clock: "2026-06-01T09:00:00.0005Z" },
      { ...arrival, clock: "2026-06-01T09:00:00.0006Z" },
    ],
    ["timer type", reset, check],
    ["ring case", arrival, { ...arrival, ring: "a" }],
    ["timer ID", reset, { ...reset, timer_id: "t" }],
    ["race ID", race, { ...race, race_id: "r" }],
    ["sequence", reset, { ...reset, seq: 2 }],
    [
      "registered loft",
      race,
      { ...race, entries: [a, { ...b, loft_id: "L1" }] },
    ],
    ["distance", race, { ...race, distances_m: { L1: 60001, L2: 90000 } }],
    [
      "replacement direction",
      replacement,
      { ...replacement, old_ring: "A2", new_ring: "A" },
    ],
  ])("detects a change in %s", (_, left, right) => {
    expect(eventsEqual(left, right)).toBe(false);
  });
});
