import type { Node, ReplayEvent } from "../types/events";
import type { EventSource, EventSourceHandlers } from "./EventSource";

/**
 * Replays the recorded scenario from /src/data/*.json.
 * All events are delivered at once; the player in the UI controls pacing.
 */
export class MockEventSource implements EventSource {
  readonly label = "mock replay";
  readonly live = false;

  constructor(
    private readonly nodes: Node[],
    private readonly events: ReplayEvent[],
  ) {}

  loadNodes(): Promise<Node[]> {
    return Promise.resolve(this.nodes);
  }

  connect(handlers: EventSourceHandlers): () => void {
    let cancelled = false;
    queueMicrotask(() => {
      for (const e of this.events) {
        if (cancelled) return;
        handlers.onEvent(e);
      }
      if (!cancelled) handlers.onEnd?.();
    });
    return () => {
      cancelled = true;
    };
  }
}
