import { eventsPath } from "@breeze/protocol";
import { exampleRaces } from "./example-races";
import { postEvent } from "./post-event";

async function load(): Promise<void> {
  const api = new URL(process.env.API_BASE_URL ?? "http://127.0.0.1:3000");
  const endpoint = new URL(eventsPath, api);
  const signal = AbortSignal.timeout(60_000);
  for (const { id, events } of Object.values(exampleRaces)) {
    for (const event of events) await postEvent(endpoint, event, signal);
    console.log(`Loaded ${id} (${events.length} accepted POSTs)`);
  }
}

load().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
