import { eventsPath } from "@breeze/protocol";
import { pause, postEvent } from "./post-event";
import { buildScenario, raceId } from "./scenario";

const shutdown = new AbortController();
process.once("SIGTERM", () => shutdown.abort());
process.once("SIGINT", () => shutdown.abort());

async function run(): Promise<void> {
  const endpoint = new URL(
    eventsPath,
    process.env.API_BASE_URL ?? "http://127.0.0.1:3000",
  );
  if (!["http:", "https:"].includes(endpoint.protocol))
    throw new Error("API_BASE_URL requires an HTTP origin");
  const scenario = buildScenario();
  const eventSpacingMs = 150;
  const replayIntervalMs = 5000;
  for (let pass = 1; ; pass++) {
    for (const event of scenario) {
      await postEvent(endpoint, event, shutdown.signal);
      await pause(eventSpacingMs, shutdown.signal);
    }
    console.info(`${raceId} pass ${pass}: ${scenario.length} POSTs accepted`);
    await pause(replayIntervalMs, shutdown.signal);
  }
}

run().catch((error: unknown) => {
  if (shutdown.signal.aborted) return;
  console.error(error);
  process.exitCode = 1;
});
