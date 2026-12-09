import { pause, postEvent } from "./post-event";
import { buildScenario } from "./scenario";

export async function runLiveFeed(
  endpoint: URL,
  signal: AbortSignal,
  wait = pause,
): Promise<void> {
  const eventSpacingMs = 3000;
  const completedRaceDisplayMs = 6000;
  const racesPerRun = 10;
  for (let completed = 0; completed < racesPerRun; completed++) {
    if (completed > 0) await wait(completedRaceDisplayMs, signal);
    signal.throwIfAborted();
    const { raceId, events } = buildScenario();
    for (const [index, event] of events.entries()) {
      await postEvent(endpoint, event, signal);
      if (event.type === "race") console.info(`Started ${raceId}`);
      if (index < events.length - 1) await wait(eventSpacingMs, signal);
    }
    console.info(`Completed ${raceId}: ${events.length} events accepted`);
  }
  console.info(`Finished all ${racesPerRun} races. Simulator stopped.`);
}
