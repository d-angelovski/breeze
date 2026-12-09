import type { RaceSnapshot } from "../events/race-fact-reader";
import { formatSpeed, rankRace } from "../races/rank-race";
import { resolveTimerClocks } from "../timers/resolve-timer-clocks";

interface LoftReturns {
  loft: string;
  registered: number;
  returned: number;
}

interface RaceOverview {
  id: string;
  releaseMs: string;
  registered: number;
  unresolved: number;
  standings: { ring: string; loft: string; speed: string }[];
}

export interface Dashboard {
  races: RaceOverview[];
  lofts: LoftReturns[];
}

export function buildDashboard(snapshots: RaceSnapshot[]): Dashboard {
  const lofts = new Map<string, LoftReturns>();
  const races = snapshots.map((race) => {
    const arrivals = resolveTimerClocks(race.facts);
    const ranked = rankRace(race, arrivals);
    const returned = new Set(ranked.map((pigeon) => pigeon.ring));
    const entryLofts = new Map<string, string>();
    for (const { ring, loftId } of race.entries) {
      entryLofts.set(ring, loftId);
      const total = lofts.get(loftId) ?? {
        loft: loftId,
        registered: 0,
        returned: 0,
      };
      total.registered++;
      if (returned.has(ring)) total.returned++;
      lofts.set(loftId, total);
    }
    return {
      id: race.raceId,
      releaseMs: race.releaseMs,
      registered: race.entries.length,
      unresolved: arrivals.filter((arrival) => arrival.correctedTimeMs === null)
        .length,
      standings: ranked.map(({ ring, speedHundredths }) => ({
        ring,
        loft: entryLofts.get(ring) ?? "",
        speed: formatSpeed(speedHundredths),
      })),
    };
  });
  return {
    races,
    lofts: [...lofts.values()].sort(
      (a, b) =>
        b.returned / b.registered - a.returned / a.registered ||
        Buffer.from(a.loft).compare(Buffer.from(b.loft)),
    ),
  };
}
