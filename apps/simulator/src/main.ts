import { eventsPath } from "@breeze/protocol";
import { runLiveFeed } from "./live-feed";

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
  await runLiveFeed(endpoint, shutdown.signal);
}

run().catch((error: unknown) => {
  if (shutdown.signal.aborted) return;
  console.error(error);
  process.exitCode = 1;
});
