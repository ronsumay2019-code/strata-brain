import type { Node, ReplayEvent } from "../types/events";
import type { EventSource, EventSourceHandlers } from "./EventSource";

/**
 * Example live adapter: Server-Sent Events, one JSON-encoded ReplayEvent per message.
 * Not used unless VITE_EVENT_STREAM_URL is set (see src/source/index.ts and README).
 * Authentication, if any, belongs on the server side (for example a same-origin
 * session cookie). Never put keys or tokens in the URL or in front-end code.
 */
export class StreamEventSource implements EventSource {
  readonly label = "live stream";
  readonly live = true;

  constructor(
    private readonly url: string,
    private readonly nodes: Node[],
  ) {}

  loadNodes(): Promise<Node[]> {
    return Promise.resolve(this.nodes);
  }

  connect(handlers: EventSourceHandlers): () => void {
    // `globalThis.EventSource` is the browser's SSE client (not our interface).
    const es = new globalThis.EventSource(this.url);
    es.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data) as ReplayEvent;
        if (isReplayEvent(event)) handlers.onEvent(event);
        else handlers.onError?.(new Error("Malformed event received"));
      } catch (err) {
        handlers.onError?.(err as Error);
      }
    };
    es.addEventListener("end", () => {
      handlers.onEnd?.();
      es.close();
    });
    es.onerror = () => handlers.onError?.(new Error("Stream connection error"));
    return () => es.close();
  }
}

function isReplayEvent(x: unknown): x is ReplayEvent {
  const e = x as Partial<ReplayEvent>;
  return (
    !!e &&
    typeof e.id === "string" &&
    typeof e.t === "number" &&
    typeof e.type === "string" &&
    typeof e.from === "string" &&
    typeof e.to === "string" &&
    typeof e.mode === "string" &&
    typeof e.narrative === "string"
  );
}
