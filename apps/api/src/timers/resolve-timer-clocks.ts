import { addMilliseconds, subtractMilliseconds } from "./decimal-milliseconds";

interface TimerReading {
  readonly timerId: string;
  readonly seq: number;
  readonly clockMs: string;
}

interface Arrival extends TimerReading {
  readonly type: "arrival";
  readonly raceId: string;
  readonly ring: string;
}

export type TimerFact =
  | Arrival
  | (TimerReading & { readonly type: "power_on" })
  | (TimerReading & {
      readonly type: "clock_check";
      readonly trueTimeMs: string;
    });

export interface ResolvedArrival extends Arrival {
  readonly correctedTimeMs: string | null;
}

function segmentOffset(segment: readonly TimerFact[]): string | null {
  if (segment[0]?.type !== "power_on") return "0";
  let offset: string | null = null;
  for (const fact of segment) {
    if (fact.type !== "clock_check") continue;
    const measured = subtractMilliseconds(fact.trueTimeMs, fact.clockMs);
    if (offset !== null && offset !== measured) return null;
    offset = measured;
  }
  return offset;
}

function appendArrivals(
  segment: readonly TimerFact[],
  arrivals: ResolvedArrival[],
): void {
  // Resolve the entire segment first: its last check can change its first arrival.
  const offset = segmentOffset(segment);
  for (const fact of segment) {
    if (fact.type === "arrival") {
      arrivals.push({
        ...fact,
        correctedTimeMs:
          offset === null ? null : addMilliseconds(fact.clockMs, offset),
      });
    }
  }
}

/** Resolve a snapshot of unique timer facts in timer ID and numeric sequence order. */
export function resolveTimerClocks(
  facts: readonly TimerFact[],
): ResolvedArrival[] {
  const ordered = [...facts].sort((a, b) => {
    if (a.timerId === b.timerId) return a.seq - b.seq;
    return a.timerId < b.timerId ? -1 : 1;
  });
  let segment: TimerFact[] = [];
  const arrivals: ResolvedArrival[] = [];
  for (const fact of ordered) {
    if (fact.type === "power_on" || fact.timerId !== segment[0]?.timerId) {
      appendArrivals(segment, arrivals);
      segment = [];
    }
    segment.push(fact);
  }
  appendArrivals(segment, arrivals);
  return arrivals;
}
