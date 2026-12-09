import { formatMilliseconds } from "../timers/decimal-milliseconds";

// The wire schema supplies a canonical UTC instant. Date handles the whole
// second only, so sub-millisecond digits survive even for pre-epoch clocks.
export function epochMilliseconds(instant: string): string {
  const wholeMs = BigInt(Date.parse(`${instant.slice(0, 19)}Z`));
  const fraction = instant.slice(20, -1).padEnd(3, "0");
  const places = fraction.length - 3;
  const scaled = wholeMs * 10n ** BigInt(places) + BigInt(fraction);
  return formatMilliseconds(scaled, places);
}
