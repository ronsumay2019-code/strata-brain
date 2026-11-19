import nodesJson from "../data/nodes.json";
import unreadableJson from "../data/scenario-record-unreadable.json";
import scenarioJson from "../data/scenario.json";
import type { Node, ReplayEvent } from "../types/events";
import type { EventSource } from "./EventSource";
import { MockEventSource } from "./MockEventSource";
import { StreamEventSource } from "./StreamEventSource";

export type { EventSource, EventSourceHandlers } from "./EventSource";

const nodes = nodesJson as unknown as Node[];

export type ScenarioKey = "main" | "record-unreadable";

/** The recorded (mock) scenarios the viewer can switch between. */
export const SCENARIOS: Record<ScenarioKey, { label: string; events: ReplayEvent[] }> = {
  main: { label: "Main: monthly sales report (mock replay)", events: scenarioJson as unknown as ReplayEvent[] },
  "record-unreadable": { label: "Record unreadable (mock replay)", events: unreadableJson as unknown as ReplayEvent[] },
};

/** Picks the event source. Swap in a live stream here (or via VITE_EVENT_STREAM_URL). */
export function createEventSource(scenario: ScenarioKey = "main"): EventSource {
  const url = import.meta.env.VITE_EVENT_STREAM_URL as string | undefined;
  if (url) return new StreamEventSource(url, nodes);
  return new MockEventSource(nodes, SCENARIOS[scenario].events);
}
