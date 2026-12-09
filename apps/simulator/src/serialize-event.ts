import { eventSchema, type WireEvent } from "@breeze/protocol";

export function serializeEvent(event: WireEvent): string {
  return JSON.stringify(eventSchema.parse(event));
}
