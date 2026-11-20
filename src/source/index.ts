import nodesJson from "../data/nodes.json";
import unreadableJson from "../data/scenario-record-unreadable.json";
import scenarioJson from "../data/scenario.json";
import bankPatchJson from "../data/scenario-bank-patch.json";
import governmentHospitalJson from "../data/scenario-government-hospital.json";
import governmentInitiativeJson from "../data/scenario-government-initiative.json";
import neverGiveUpJson from "../data/scenario-never-give-up.json";
import demoScenariosJson from "../data/demo-scenarios.json";
import type { Node, ReplayEvent } from "../types/events";
import type { EventSource } from "./EventSource";
import { MockEventSource } from "./MockEventSource";
import { StreamEventSource } from "./StreamEventSource";

export type { EventSource, EventSourceHandlers } from "./EventSource";

const nodes = nodesJson as unknown as Node[];

/** Preset demo scenarios (mock replay: demo mode). Visitors pick a preset query; they cannot type their own. */
export type DemoScenarioKey = "never-give-up" | "bank-patch" | "government-initiative" | "government-hospital";
export type ScenarioKey = "main" | "record-unreadable" | DemoScenarioKey;

export interface DemoScenarioMeta {
  slug: DemoScenarioKey;
  title: string;
  presetQuery: string;
  holdMeaning: string;
  label: string;
  override?: string;
}
export const DEMO_SCENARIOS = demoScenariosJson as DemoScenarioMeta[];
export const isDemoScenario = (k: string): k is DemoScenarioKey => DEMO_SCENARIOS.some((d) => d.slug === k);

/** The recorded (mock) scenarios the viewer can switch between. */
export const SCENARIOS: Record<ScenarioKey, { label: string; events: ReplayEvent[] }> = {
  main: { label: "Main: monthly sales report (mock replay)", events: scenarioJson as unknown as ReplayEvent[] },
  "record-unreadable": { label: "Record unreadable (mock replay)", events: unreadableJson as unknown as ReplayEvent[] },
  "never-give-up": { label: "Preset: Never give up (mock replay · demo mode)", events: neverGiveUpJson as unknown as ReplayEvent[] },
  "bank-patch": { label: "Preset: Bank patch (mock replay · demo mode)", events: bankPatchJson as unknown as ReplayEvent[] },
  "government-initiative": { label: "Preset: A government initiative (mock replay · demo mode)", events: governmentInitiativeJson as unknown as ReplayEvent[] },
  "government-hospital": { label: "Preset: A government hospital (mock replay · demo mode)", events: governmentHospitalJson as unknown as ReplayEvent[] },
};

export const isScenarioKey = (k: string | null): k is ScenarioKey => !!k && Object.prototype.hasOwnProperty.call(SCENARIOS, k);

/** Picks the event source. Swap in a live stream here (or via VITE_EVENT_STREAM_URL). */
export function createEventSource(scenario: ScenarioKey = "main"): EventSource {
  const url = import.meta.env.VITE_EVENT_STREAM_URL as string | undefined;
  if (url) return new StreamEventSource(url, nodes);
  return new MockEventSource(nodes, SCENARIOS[scenario].events);
}
