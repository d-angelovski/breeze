import { setTimeout as delay } from "node:timers/promises";
import type { WireEvent } from "@breeze/protocol";
import { serializeEvent } from "./serialize-event";

export function pause(ms: number, signal: AbortSignal): Promise<void> {
  return delay(ms, undefined, { signal });
}

const requestTimeoutMs = 5000;
const maxBackoffMs = 5000;

export async function postEvent(
  endpoint: URL,
  event: WireEvent,
  signal: AbortSignal,
  wait = pause,
): Promise<void> {
  const body = serializeEvent(event);
  let backoffMs = 250;
  for (;;) {
    signal.throwIfAborted();
    const timeout = AbortSignal.timeout(requestTimeoutMs);
    let response: Response | undefined;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        redirect: "manual",
        signal: AbortSignal.any([signal, timeout]),
      });
    } catch (error) {
      signal.throwIfAborted();
      const fetchFailed =
        typeof error === "object" &&
        error !== null &&
        "name" in error &&
        error.name === "TypeError";
      if (!fetchFailed && !timeout.aborted) throw error;
    }
    if (response) {
      await response.body?.cancel();
      if (response.ok) return;
      if (
        response.status !== 408 &&
        response.status !== 429 &&
        response.status < 500
      ) {
        throw new Error(
          `POST ${event.type} rejected with HTTP ${response.status}`,
        );
      }
    }
    console.warn(
      `Retrying ${event.type} in ${backoffMs} ms (${response?.status ?? "connection or timeout"})`,
    );
    await wait(backoffMs, signal);
    backoffMs = Math.min(backoffMs * 2, maxBackoffMs);
  }
}
