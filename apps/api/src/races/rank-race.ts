import { subtractMilliseconds } from "../timers/decimal-milliseconds";
import type { ResolvedArrival } from "../timers/resolve-timer-clocks";

export interface RaceRegistration {
  readonly raceId: string;
  readonly releaseMs: string;
  readonly entries: readonly { ring: string; distanceM: string }[];
}

export interface RankedPigeon {
  ring: string;
  speedHundredths: bigint;
}

export function formatSpeed(hundredths: bigint): string {
  return `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, "0")}`;
}

interface Fraction {
  numerator: bigint;
  denominator: bigint;
}

// PostgreSQL supplies decimal text. Keep distances and elapsed milliseconds exact
// until sorting and rounding are both complete.
function decimalFraction(value: string): Fraction {
  const point = value.indexOf(".");
  const places = point < 0 ? 0 : value.length - point - 1;
  return {
    numerator: BigInt(value.replace(".", "")),
    denominator: 10n ** BigInt(places),
  };
}

function compare(a: Fraction, b: Fraction): number {
  const difference = a.numerator * b.denominator - b.numerator * a.denominator;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

function roundedHundredths({ numerator, denominator }: Fraction): bigint {
  return (100n * numerator + denominator / 2n) / denominator;
}

export function rankRace(
  race: RaceRegistration,
  arrivals: readonly ResolvedArrival[],
): RankedPigeon[] {
  const distances = new Map(
    race.entries.map((entry) => [entry.ring, entry.distanceM]),
  );
  const fastest = new Map<string, Fraction>();
  for (const arrival of arrivals) {
    if (arrival.raceId !== race.raceId || arrival.correctedTimeMs === null)
      continue;
    const distance = distances.get(arrival.ring);
    if (distance === undefined) continue;
    const flight = decimalFraction(
      subtractMilliseconds(arrival.correctedTimeMs, race.releaseMs),
    );
    if (flight.numerator <= 0n) continue;
    const metres = decimalFraction(distance);
    const speed = {
      numerator: metres.numerator * 60000n * flight.denominator,
      denominator: metres.denominator * flight.numerator,
    };
    // For one registered ring the distance is fixed, so its fastest flight is its first return.
    const previous = fastest.get(arrival.ring);
    if (!previous || compare(speed, previous) > 0)
      fastest.set(arrival.ring, speed);
  }
  return [...fastest]
    .sort(
      ([ringA, speedA], [ringB, speedB]) =>
        // For valid Unicode, UTF-8 byte order equals code-point order.
        compare(speedB, speedA) ||
        Buffer.from(ringA).compare(Buffer.from(ringB)),
    )
    .map(([ring, speed]) => ({
      ring,
      speedHundredths: roundedHundredths(speed),
    }));
}
