import nodesJson from "../data/nodes.json";
import scenarioJson from "../data/scenario.json";
import type { Node, ReplayEvent } from "../types/events";
import type { EventSource } from "./EventSource";
import { MockEventSource } from "./MockEventSource";
import { StreamEventSource } from "./StreamEventSource";

export type { EventSource, EventSourceHandlers } from "./EventSource";

const nodes = nodesJson as unknown as Node[];
const events = scenarioJson as unknown as ReplayEvent[];

/** Picks the event source. Swap in a live stream here (or via VITE_EVENT_STREAM_URL). */
export function createEventSource(): EventSource {
  const url = import.meta.env.VITE_EVENT_STREAM_URL as string | undefined;
  if (url) return new StreamEventSource(url, nodes);
  return new MockEventSource(nodes, events);
}
