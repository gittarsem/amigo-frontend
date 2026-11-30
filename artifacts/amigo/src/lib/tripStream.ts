import { getAccessToken } from "../auth/auth-storage";
import { API_BASE_URL, isAuthRejection, refreshAccessTokenOnce } from "../api/tripApi";

/*
 * Live planner progress over server-sent events.
 *
 * EventSource cannot send the Authorization header, so this reads the stream with fetch.
 * It reconnects with Last-Event-ID when the server closes a long stream, and stops for good
 * after the `done` of `untilJob`, when the trip is gone or the user is not a member.
 */

export type TripStreamEventName =
  | "status"
  | "tool"
  | "message"
  | "trip_updated"
  | "decision_opened"
  | "decision_voted"
  | "decision_resolved"
  | "votes_updated"
  | "error"
  | "done";

export interface TripStreamEvent {
  id: string | null;
  event: TripStreamEventName | string;
  data: Record<string, unknown>;
}

export interface FollowTripOptions {
  untilJob?: string;
  onEvent: (event: TripStreamEvent) => void;
  /** The stream gave up: membership lost, trip gone, rate limited, or the planner is down. */
  onFatal?: (message: string, status: number | null) => void;
  /** The `done` of `untilJob` arrived. */
  onFinished?: () => void;
}

const MAX_BUFFER_CHARS = 1_000_000;
const MAX_FAILED_ATTEMPTS = 6;

class FatalStreamError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

async function readErrorMessage(response: Response): Promise<{ message: string | null; data: unknown }> {
  try {
    const data: unknown = await response.json();
    const message =
      data && typeof data === "object" && typeof (data as { message?: unknown }).message === "string"
        ? ((data as { message: string }).message.trim() || null)
        : null;
    return { message, data };
  } catch {
    return { message: null, data: null };
  }
}

/** Incremental SSE parser (WHATWG rules: CR, LF or CRLF line ends; one leading space trimmed). */
export function createSseParser(dispatch: (event: TripStreamEvent) => void, onId: (id: string) => void) {
  let buffer = "";
  let eventName = "";
  let dataLines: string[] = [];
  let lastId: string | null = null;

  function handleLine(line: string) {
    if (line === "") {
      if (dataLines.length > 0 && eventName) {
        try {
          const parsed: unknown = JSON.parse(dataLines.join("\n"));
          if (parsed && typeof parsed === "object") {
            dispatch({ id: lastId, event: eventName, data: parsed as Record<string, unknown> });
          }
        } catch {
          // Not JSON: the planner's events always are, so this is noise.
        }
      }
      eventName = "";
      dataLines = [];
      return;
    }
    if (line.startsWith(":")) return;

    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);

    if (field === "event") eventName = value;
    else if (field === "data") dataLines.push(value);
    else if (field === "id" && !value.includes("\0")) {
      lastId = value;
      onId(value);
    }
  }

  return {
    push(chunk: string) {
      buffer += chunk;
      let start = 0;
      for (let i = 0; i < buffer.length; i++) {
        const char = buffer[i];
        if (char !== "\n" && char !== "\r") continue;
        if (char === "\r" && i === buffer.length - 1) break; // may be the first half of CRLF
        const line = buffer.slice(start, i);
        if (char === "\r" && buffer[i + 1] === "\n") i++;
        start = i + 1;
        handleLine(line);
      }
      buffer = buffer.slice(start);
      if (buffer.length > MAX_BUFFER_CHARS) {
        throw new Error("stream line too long");
      }
    },
    end() {
      if (buffer.endsWith("\r")) handleLine(buffer.slice(0, -1));
      buffer = "";
      eventName = "";
      dataLines = [];
    },
  };
}

/** Opens the trip stream. Call the returned function to close it (leaving the screen). */
export function followTripStream(tripId: string, options: FollowTripOptions): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  let lastEventId: string | null = null;
  let finished = false;

  const query = options.untilJob ? `?untilJob=${encodeURIComponent(options.untilJob)}` : "";
  const url = `${API_BASE_URL}/api/trips/${encodeURIComponent(tripId)}/stream${query}`;

  async function connectOnce(refreshed: boolean): Promise<boolean> {
    const headers: Record<string, string> = { Accept: "text/event-stream" };
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (lastEventId) headers["Last-Event-ID"] = lastEventId;

    const response = await fetch(url, { headers, signal, credentials: "include", cache: "no-store" });

    if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream")) {
      const { message, data } = await readErrorMessage(response);
      if (!refreshed && isAuthRejection(response.status, data) && (await refreshAccessTokenOnce())) {
        return connectOnce(true);
      }
      if (response.status >= 500) {
        throw new Error(message ?? `HTTP ${response.status}`); // retried
      }
      throw new FatalStreamError(message ?? `The live updates stopped (HTTP ${response.status}).`, response.status);
    }

    let received = false;
    const decoder = new TextDecoder();
    const parser = createSseParser(
      (event) => {
        if (finished || signal.aborted) return;
        received = true;
        options.onEvent(event);
        if (
          event.event === "done" &&
          options.untilJob &&
          event.data.job_id === options.untilJob
        ) {
          finished = true;
          controller.abort();
          options.onFinished?.();
        }
      },
      (id) => {
        lastEventId = id;
      },
    );

    const reader = response.body?.getReader();
    if (!reader) throw new Error("stream has no body");
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        parser.push(decoder.decode(value, { stream: true }));
      }
      parser.push(decoder.decode());
      parser.end();
    } finally {
      reader.releaseLock();
    }
    return received;
  }

  void (async () => {
    let failures = 0;
    while (!signal.aborted && !finished) {
      try {
        const receivedEvents = await connectOnce(false);
        // The server closes long streams on purpose; reconnect and resume from Last-Event-ID.
        failures = receivedEvents ? 0 : failures + 1;
      } catch (error) {
        if (signal.aborted || finished) return;
        if (error instanceof FatalStreamError) {
          options.onFatal?.(error.message, error.status);
          return;
        }
        failures += 1;
      }
      if (failures >= MAX_FAILED_ATTEMPTS) {
        options.onFatal?.("Live updates are unavailable right now. The page will still refresh.", null);
        return;
      }
      await sleep(Math.min(1000 * 2 ** failures, 15_000), signal);
    }
  })();

  return () => controller.abort();
}
