import {
  resolveTimerClocks,
  type TimerFact,
} from "../src/timers/resolve-timer-clocks";

function arrival(seq: number, clockMs: string, timerId = "T") {
  return {
    type: "arrival",
    timerId,
    seq,
    clockMs,
    raceId: "race",
    ring: "A",
  } as const;
}
function reset(seq: number, timerId = "T"): TimerFact {
  return { type: "power_on", timerId, seq, clockMs: "0" };
}
function check(
  seq: number,
  clockMs: string,
  trueTimeMs: string,
  timerId = "T",
): TimerFact {
  return { type: "clock_check", timerId, seq, clockMs, trueTimeMs };
}

describe("timer clock reconstruction", () => {
  it("returns no arrivals for an empty timeline or one containing only resets and checks", () => {
    expect(resolveTimerClocks([])).toEqual([]);
    expect(
      resolveTimerClocks([reset(0), reset(1), check(2, "1", "2")]),
    ).toEqual([]);
  });

  it("uses the initial clock even when initial checks disagree and leaves an unchecked reset unresolved", () => {
    const initial = arrival(-8, "-0.125");
    const later = arrival(20, "123");
    expect(
      resolveTimerClocks([
        check(-9, "1", "101"),
        later,
        reset(10),
        check(-7, "2", "55"),
        initial,
      ]),
    ).toEqual([
      { ...initial, correctedTimeMs: "-0.125" },
      { ...later, correctedTimeMs: null },
    ]);
  });

  it("resolves the signed-sequence arrival to 2026-06-01 09:45 UTC in forward and reverse delivery order", () => {
    const scan = arrival(-2, "900000"); // 00:15 on the reset clock
    const evidence = check(0, "1800000", "1780308000000"); // 00:30 corresponds to 10:00 UTC
    const facts = [reset(-3), scan, evidence];
    const reversed = Object.freeze([...facts].reverse());
    const expected = [{ ...scan, correctedTimeMs: "1780307100000" }];
    expect(resolveTimerClocks(facts)).toEqual(expected);
    expect(resolveTimerClocks(reversed)).toEqual(expected);
    expect(reversed).toEqual([evidence, scan, facts[0]]);
  });

  it("uses numeric sequence order with gaps and corrects arrivals on both sides of a check", () => {
    const earlier = arrival(7, "80");
    const later = arrival(11, "110");
    const facts = [later, check(10, "90", "190"), reset(2), earlier];
    expect(resolveTimerClocks(facts)).toEqual([
      { ...earlier, correctedTimeMs: "180" },
      { ...later, correctedTimeMs: "210" },
    ]);
  });

  it("revises a provisional initial-clock arrival when a lower-sequence reset and then its check arrive", () => {
    const scan = arrival(11, "900000");
    expect(resolveTimerClocks([scan])).toEqual([
      { ...scan, correctedTimeMs: "900000" },
    ]);
    const incomplete = [scan, reset(10)];
    expect(resolveTimerClocks(incomplete)).toEqual([
      { ...scan, correctedTimeMs: null },
    ]);
    expect(
      resolveTimerClocks([
        ...incomplete,
        check(12, "1800000", "1780308000000"),
      ]),
    ).toEqual([{ ...scan, correctedTimeMs: "1780307100000" }]);
  });

  it("invalidates a previously corrected arrival after a late reset until a check for its new segment arrives", () => {
    const first = arrival(4, "5");
    const second = arrival(22, "10");
    const facts = [reset(1), first, check(8, "7", "107"), second];
    const firstResult = { ...first, correctedTimeMs: "105" };
    expect(resolveTimerClocks(facts)).toEqual([
      firstResult,
      { ...second, correctedTimeMs: "110" },
    ]);
    const split = [...facts, reset(15)];
    expect(resolveTimerClocks(split)).toEqual([
      firstResult,
      { ...second, correctedTimeMs: null },
    ]);
    expect(resolveTimerClocks([...split, check(26, "12", "312")])).toEqual([
      firstResult,
      { ...second, correctedTimeMs: "310" },
    ]);
  });

  it("accepts equal offsets at different decimal scales and applies negative corrections across the epoch", () => {
    const scan = arrival(3, "0.00009");
    expect(
      resolveTimerClocks([
        reset(1),
        check(2, "100.10", "99.9999"),
        scan,
        check(7, "1.1", "0.999900"),
      ]),
    ).toEqual([{ ...scan, correctedTimeMs: "-0.10001" }]);
  });

  it("a contradictory check invalidates its whole segment while a later segment with a verified zero offset stays resolved", () => {
    const before = arrival(2, "0.0003");
    const after = arrival(6, "10");
    const later = arrival(12, "100");
    const facts = [
      reset(1),
      before,
      check(3, "0.0004", "1780304400000.0002"),
      after,
      reset(10),
      later,
      check(13, "101", "101"),
    ];
    expect(resolveTimerClocks(facts)).toEqual([
      { ...before, correctedTimeMs: "1780304400000.0001" },
      { ...after, correctedTimeMs: "1780304400009.9998" },
      { ...later, correctedTimeMs: "100" },
    ]);
    expect(
      resolveTimerClocks([
        ...facts,
        check(4, "0.0004", "1780304400000.00021"),
        check(5, "0.0004", "1780304400000.0002"),
      ]),
    ).toEqual([
      { ...before, correctedTimeMs: null },
      { ...after, correctedTimeMs: null },
      { ...later, correctedTimeMs: "100" },
    ]);
  });

  it("isolates resets and checks even when two timers reuse the same sequence numbers", () => {
    const a = arrival(2, "40", "A");
    const b = arrival(2, "40", "B");
    const aLater = arrival(5, "60", "A");
    const bLater = arrival(5, "60", "B");
    const facts = [
      bLater,
      aLater,
      b,
      a,
      reset(1, "B"),
      check(3, "40", "240", "A"),
      reset(1, "A"),
      reset(4, "A"),
    ];
    expect(resolveTimerClocks(facts)).toEqual([
      { ...a, correctedTimeMs: "240" },
      { ...aLater, correctedTimeMs: null },
      { ...b, correctedTimeMs: null },
      { ...bLater, correctedTimeMs: null },
    ]);
    expect(resolveTimerClocks([...facts, check(3, "40", "140", "B")])).toEqual([
      { ...a, correctedTimeMs: "240" },
      { ...aLater, correctedTimeMs: null },
      { ...b, correctedTimeMs: "140" },
      { ...bLater, correctedTimeMs: "160" },
    ]);
  });
});
