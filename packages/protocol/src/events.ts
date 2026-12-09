import { isDeepStrictEqual } from "node:util";
import { z } from "zod";

const id = z.string().min(1);
const utcInstant = z
  .string()
  .transform((value) =>
    value
      .replace(/[+-]00(?::?00)?$/, "Z")
      .replace(/(T\d{2}:\d{2})Z$/, "$1:00Z")
      .replace(",", "."),
  )
  .pipe(z.iso.datetime())
  .transform((value) => {
    const [seconds, fraction] = value.slice(0, -1).split(".");
    const digits = fraction?.replace(/0+$/, "");
    return digits ? `${seconds}.${digits}Z` : `${seconds}Z`;
  });

const timerFields = {
  timer_id: id,
  // JSON and PostgreSQL treat -0 and 0 as the same sequence.
  seq: z.int().transform((value) => (value === 0 ? 0 : value)),
  clock: utcInstant,
};

const entry = z.object({ ring: id, loft_id: id });

// Validate map entries as pairs so every opaque loft ID survives, including "__proto__".
const distances = z
  .preprocess(
    (value) => {
      if (typeof value !== "object" || value === null || Array.isArray(value))
        return undefined;
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== null && prototype !== Object.prototype)
        return undefined;
      return Object.entries(value);
    },
    z.array(z.tuple([id, z.number().positive()])),
  )
  .transform((pairs) => Object.fromEntries(pairs));

export const raceSchema = z
  .object({
    type: z.literal("race"),
    race_id: id,
    release_at: utcInstant,
    entries: z.array(entry),
    distances_m: distances,
  })
  .superRefine((race, ctx) => {
    const rings = new Set<string>();
    for (const [index, { ring, loft_id }] of race.entries.entries()) {
      if (rings.has(ring)) {
        ctx.addIssue({
          code: "custom",
          path: ["entries", index, "ring"],
          message: "Ring is registered twice",
        });
      }
      rings.add(ring);
      if (!Object.hasOwn(race.distances_m, loft_id)) {
        ctx.addIssue({
          code: "custom",
          path: ["distances_m", loft_id],
          message: "Registered loft needs a distance",
        });
      }
    }
  });

export const arrivalSchema = z.object({
  type: z.literal("arrival"),
  ...timerFields,
  race_id: id,
  ring: id,
});
export const powerOnSchema = z.object({
  type: z.literal("power_on"),
  ...timerFields,
});
export const clockCheckSchema = z.object({
  type: z.literal("clock_check"),
  ...timerFields,
  true_time: utcInstant,
});
export const ringReplacedSchema = z.object({
  type: z.literal("ring_replaced"),
  old_ring: id,
  new_ring: id,
});

export const eventSchema = z.discriminatedUnion("type", [
  raceSchema,
  arrivalSchema,
  powerOnSchema,
  clockCheckSchema,
  ringReplacedSchema,
]);
export type WireEvent = z.infer<typeof eventSchema>;

type RaceEntry = z.infer<typeof entry>;

export function sortedRaceEntries(entries: readonly RaceEntry[]): RaceEntry[] {
  return [...entries].sort((a, b) =>
    a.ring < b.ring ? -1 : a.ring > b.ring ? 1 : 0,
  );
}

function canonicalEvent(input: unknown): WireEvent {
  const event = eventSchema.parse(input);
  if (event.type === "race") event.entries = sortedRaceEntries(event.entries);
  return event;
}

/** Compares validated semantic content. Malformed input raises ZodError. */
export function eventsEqual(left: unknown, right: unknown): boolean {
  return isDeepStrictEqual(canonicalEvent(left), canonicalEvent(right));
}
