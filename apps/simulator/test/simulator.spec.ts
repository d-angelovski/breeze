import { createServer } from "node:http";
import type { WireEvent } from "@breeze/protocol";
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
  replies: (number | "disconnect")[],
  run: (url: URL, bodies: string[]) => Promise<void>,
): Promise<void> {
  const bodies: string[] = [];
  const server = createServer(async (req, res) => {
    req.setEncoding("utf8");
    let body = "";
    for await (const chunk of req) body += chunk;
    bodies.push(body);
    const reply = replies[bodies.length - 1] ?? 400;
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
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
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
  it("recovers from disconnects, throttling and repeated server errors with capped backoff", async () => {
    await withReceiver(
      ["disconnect", 429, 500, 502, 503, 503, 503, 204],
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

it("regenerates the same namespaced wire messages and reordered timer sequences on each pass", () => {
  const scenario = buildScenario();
  expect(buildScenario().map(serializeEvent)).toEqual(
    scenario.map(serializeEvent),
  );
  const sequences = scenario.flatMap((event) =>
    "timer_id" in event && event.timer_id === "sim-north-timer"
      ? [event.seq]
      : [],
  );
  expect(sequences).toEqual([4, 1, 2, 3, 3, 5]);
  expect(scenario.at(-1)?.type).toBe("clock_check");
  for (const event of scenario) {
    if ("timer_id" in event) expect(event.timer_id).toMatch(/^sim-/);
    if ("race_id" in event) expect(event.race_id).toMatch(/^sim-/);
    if (event.type === "arrival") expect(event.ring).toMatch(/^sim-/);
    if (event.type === "race") {
      for (const entry of event.entries) {
        expect(entry.ring).toMatch(/^sim-/);
        expect(entry.loft_id).toMatch(/^sim-/);
      }
      for (const loft of Object.keys(event.distances_m))
        expect(loft).toMatch(/^sim-/);
    }
    if (event.type === "ring_replaced") {
      expect(event.old_ring).toMatch(/^sim-/);
      expect(event.new_ring).toMatch(/^sim-/);
    }
  }
});
