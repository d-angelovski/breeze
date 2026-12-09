// Clock facts use plain decimal epoch milliseconds, including fractions.
export function formatMilliseconds(units: bigint, places: number): string {
  if (places === 0) return units.toString();
  const digits = (units < 0n ? -units : units)
    .toString()
    .padStart(places + 1, "0");
  const whole = digits.slice(0, -places);
  const fraction = digits.slice(-places).replace(/0+$/, "");
  return (units < 0n ? "-" : "") + whole + (fraction ? `.${fraction}` : "");
}

function fractionalPlaces(value: string): number {
  const point = value.indexOf(".");
  return point < 0 ? 0 : value.length - point - 1;
}

function combine(left: string, right: string, sign: bigint): string {
  const leftPlaces = fractionalPlaces(left);
  const rightPlaces = fractionalPlaces(right);
  const places = Math.max(leftPlaces, rightPlaces);
  const a = BigInt(left.replace(".", "")) * 10n ** BigInt(places - leftPlaces);
  const b =
    BigInt(right.replace(".", "")) * 10n ** BigInt(places - rightPlaces);
  return formatMilliseconds(a + sign * b, places);
}

export function addMilliseconds(left: string, right: string): string {
  return combine(left, right, 1n);
}

export function subtractMilliseconds(left: string, right: string): string {
  return combine(left, right, -1n);
}
