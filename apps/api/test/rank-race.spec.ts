import { type RaceRegistration, rankRace } from "../src/races/rank-race";
import type { ResolvedArrival } from "../src/timers/resolve-timer-clocks";

const race: RaceRegistration = {
  raceId: "R",
  releaseMs: "0",
  entries: [
    { ring: "A", distanceM: "60000" },
    { ring: "B", distanceM: "90000" },
  ],
};
function arrival(
  ring: string,
  correctedTimeMs: string | null,
  raceId = "R",
): ResolvedArrival {
  return {
    type: "arrival",
    timerId: "T",
    seq: 1,
    clockMs: "0",
    raceId,
    ring,
    correctedTimeMs,
  };
}

describe("rankRace", () => {
  it("chooses the first strictly post-release corrected scan from any timer for each registered ring", () => {
    const scans = [
      arrival("B", "4500000"),
      arrival("A", "5400000"),
      arrival("A", "-1"),
      arrival("A", "0"),
      arrival("A", null),
      arrival("a", "1"),
      arrival("A", "1", "other"),
      { ...arrival("A", "3600000"), timerId: "T2" },
    ];
    expect(rankRace(race, scans)).toEqual([
      { ring: "B", speedHundredths: 120000n },
      { ring: "A", speedHundredths: 100000n },
    ]);
    expect(rankRace(race, [...scans].reverse())).toEqual(rankRace(race, scans));
  });

  it("orders raw speeds even when sub-millisecond differences disappear from displayed speeds", () => {
    const tiedDistances = {
      ...race,
      entries: [
        { ring: "A", distanceM: "1" },
        { ring: "B", distanceM: "1" },
      ],
    };
    expect(
      rankRace(tiedDistances, [
        arrival("A", "60000.0000000000000001"),
        arrival("B", "60000"),
      ]),
    ).toEqual([
      { ring: "B", speedHundredths: 100n },
      { ring: "A", speedHundredths: 100n },
    ]);
  });

  it("breaks exact speed ties in Unicode code-point order", () => {
    const rings = ["𐀀", "\uE000", "A"];
    const tied = {
      ...race,
      entries: rings.map((ring) => ({ ring, distanceM: "2" })),
    };
    expect(
      rankRace(
        tied,
        rings.map((ring) => arrival(ring, "60000")),
      ),
    ).toEqual([
      { ring: "A", speedHundredths: 200n },
      { ring: "\uE000", speedHundredths: 200n },
      { ring: "𐀀", speedHundredths: 200n },
    ]);
  });

  it("rounds a decimal half-cent up only at output", () => {
    expect(
      rankRace({ ...race, entries: [{ ring: "A", distanceM: "1.005" }] }, [
        arrival("A", "60000"),
      ]),
    ).toEqual([{ ring: "A", speedHundredths: 101n }]);
  });

  it("subtracts absolute epochs exactly before calculating sub-millisecond flights", () => {
    const tiny = {
      ...race,
      releaseMs: "1780304400000.4",
      entries: [{ ring: "A", distanceM: "1" }],
    };
    expect(rankRace(tiny, [arrival("A", "1780304400000.4")])).toEqual([]);
    expect(rankRace(tiny, [arrival("A", "1780304400000.5")])).toEqual([
      { ring: "A", speedHundredths: 60000000n },
    ]);
  });
});
