import { createServer } from "node:http";
import { eventSchema, type WireEvent } from "@breeze/protocol";
import { runLiveFeed } from "../src/live-feed";
import { postEvent } from "../src/post-event";
import { buildScenario } from "../src/scenario";
import { serializeEvent } from "../src/serialize-event";

const event: WireEvent = {
  type: "power_on",
  timer_id: "sim-retry-test",
  seq: 2,
  clock: "1970-01-01T00:00:00Z",
};

async function withReceiver(
  replies: (number | "disconnect" | "timeout")[],
  run: (url: URL, bodies: string[]) => Promise<void>,
): Promise<void> {
  const bodies: string[] = [];
  const server = createServer(async (req, res) => {
    req.setEncoding("utf8");
    let body = "";
    for await (const chunk of req) body += chunk;
    bodies.push(body);
    const reply = replies[bodies.length - 1] ?? 400;
    if (reply === "timeout") return;
    if (reply === "disconnect") {
      req.socket.destroy();
      return;
    }
    res.writeHead(req.method === "POST" && req.url === "/events" ? reply : 404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Expected a TCP listener");
    await run(new URL(`http://127.0.0.1:${address.port}/events`), bodies);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
      server.closeAllConnections();
    });
  }
}

describe("simulator delivery", () => {
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("repeats the identical POST body after a 503 and stops retrying on 204", async () => {
    await withReceiver([503, 204], async (url, bodies) => {
      const waits: number[] = [];
      await postEvent(url, event, new AbortController().signal, async (ms) => {
        waits.push(ms);
      });
      expect(waits).toEqual([250]);
      expect(bodies).toEqual([serializeEvent(event), serializeEvent(event)]);
    });
  });
  it("retries after a lost response times out, with the original bytes", async () => {
    await withReceiver(["timeout", 204], async (url, bodies) => {
      await postEvent(url, event, new AbortController().signal, async () => {});
      expect(bodies).toEqual([serializeEvent(event), serializeEvent(event)]);
    });
  }, 15000);
  it("recovers from disconnects, throttling and repeated server errors with capped backoff", async () => {
    await withReceiver(
      ["disconnect", 408, 429, 500, 502, 503, 503, 204],
      async (url, bodies) => {
        const waits: number[] = [];
        await postEvent(
          url,
          event,
          new AbortController().signal,
          async (ms) => {
            waits.push(ms);
          },
        );
        expect(waits).toEqual([250, 500, 1000, 2000, 4000, 5000, 5000]);
        expect(bodies).toEqual(Array(8).fill(serializeEvent(event)));
      },
    );
  });
  it.each([400, 409])("reports HTTP %i after one attempt", async (status) => {
    await withReceiver([status], async (url, bodies) => {
      await expect(
        postEvent(url, event, new AbortController().signal),
      ).rejects.toThrow(`HTTP ${status}`);
      expect(bodies).toHaveLength(1);
    });
  });

  it("stops before the next attempt when shutdown interrupts backoff", async () => {
    await withReceiver([503, 204], async (url, bodies) => {
      const controller = new AbortController();
      await expect(
        postEvent(url, event, controller.signal, async () =>
          controller.abort(),
        ),
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(bodies).toHaveLength(1);
    });
  });
});

it("finishes ten complete races, sends each accepted event once, and exits before starting an eleventh", async () => {
  const eventsPerRace = buildScenario().events.length;
  const total = 10 * eventsPerRace;
  await withReceiver(Array(total).fill(204), async (url, bodies) => {
    const pausedAfter: number[] = [];
    await runLiveFeed(url, new AbortController().signal, async () => {
      pausedAfter.push(bodies.length);
    });
    expect(bodies).toHaveLength(total);
    expect(pausedAfter).not.toContain(total);
    const received = bodies.map((body) => eventSchema.parse(JSON.parse(body)));
    const ids = received.flatMap((event) =>
      event.type === "race" ? [event.race_id] : [],
    );
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
    const identities = received.map((event) => {
      if (event.type === "race") return event.race_id;
      if ("timer_id" in event) return `${event.timer_id}/${event.seq}`;
      return `${event.old_ring}/${event.new_ring}`;
    });
    expect(new Set(identities).size).toBe(total);
    for (const [index, id] of ids.entries()) {
      const batch = received.slice(
        index * eventsPerRace,
        (index + 1) * eventsPerRace,
      );
      expect(batch[0]).toMatchObject({ type: "race", race_id: id });
      expect(batch.at(-1)).toMatchObject({
        type: "arrival",
        race_id: id,
        ring: "sim-ivy",
      });
      expect(id).toMatch(/^sim-live-/);
      const arrivals = received.filter(
        (e) => e.type === "arrival" && e.race_id === id,
      );
      expect(arrivals.length).toBeGreaterThan(1);
    }
  });
});

it("varies flight times and keeps a delayed check in sequence after the arrival it corrects", () => {
  const release = Date.parse("2026-06-01T09:00:00Z");
  const fast = buildScenario("test", release, (min) => min);
  const slow = buildScenario("test", release, (_, max) => max - 1);
  expect(fast.events.map(serializeEvent)).not.toEqual(
    slow.events.map(serializeEvent),
  );
  expect(fast.events).toContainEqual({
    type: "arrival",
    timer_id: "sim-live-test-east",
    seq: 1,
    race_id: fast.raceId,
    ring: "sim-fern",
    clock: "2026-06-01T09:55:00.000Z",
  });
  const north = fast.events.filter(
    (e) => "timer_id" in e && e.timer_id === "sim-live-test-north",
  );
  expect(north.map((e) => e.type)).toEqual([
    "power_on",
    "arrival",
    "arrival",
    "clock_check",
    "arrival",
  ]);
  expect(north.flatMap((e) => ("seq" in e ? [e.seq] : []))).toEqual([
    2, 3, 1, 4, 5,
  ]);
});
