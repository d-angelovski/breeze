import { createRequire } from "node:module";
import { resolve } from "node:path";
import { parseEvent } from "../apps/api/src/events/parse-event";
import { serializeEvent } from "../apps/simulator/src/serialize-event";

test.each(["api", "simulator"])(
  "%s loads the shared protocol by its workspace name",
  (app) => {
    const fromApp = createRequire(
      resolve(__dirname, "../apps", app, "dist/main.js"),
    );
    expect(fromApp("@breeze/protocol").eventsPath).toBe("/events");
  },
);

test("the API parses the simulator's serialized event with the shared wire contract", () => {
  const event = {
    type: "clock_check",
    timer_id: "timer",
    seq: -1,
    clock: "1970-01-01T00:00:00.000500Z",
    true_time: "2026-06-01T09:00:00+00:00",
  } as const;
  expect(parseEvent(JSON.parse(serializeEvent(event)))).toEqual({
    ...event,
    clock: "1970-01-01T00:00:00.0005Z",
    true_time: "2026-06-01T09:00:00Z",
  });
});
