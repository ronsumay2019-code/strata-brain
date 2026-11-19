// Event model for the agent-system visualizer.
// Every piece of UI state is derived from an ordered list of ReplayEvent.

export type Mode = "THINKING" | "ACCEPTED" | "RELEASED";

export type Chapter =
  | "Query"
  | "Thinking"
  | "Options"
  | "Acceptance"
  | "Build"
  | "Approvals"
  | "Testing"
  | "Verification"
  | "Release";

export type Status = "info" | "running" | "waiting" | "ok" | "fail" | "declined" | "n/a";

export type NodeKind =
  | "user"
  | "orchestrator"
  | "verifier"
  | "brain"
  | "agent"
  | "tool"
  | "connector"
  | "api";

export type EventType =
  | "query"
  | "mode_change"
  | "thinking_step"
  | "options_presented"
  | "option_selected"
  | "restatement"
  | "acceptance"
  | "handoff"
  | "agent_message"
  | "tool_call"
  | "tool_result"
  | "connector_call"
  | "connector_result"
  | "api_request"
  | "api_response"
  | "approval_requested"
  | "approval_answered"
  | "verifier_check"
  | "verifier_result"
  | "release"
  | "error";

/** Runtime lists of the enums (used by the validator and the UI). */
export const MODES: readonly Mode[] = ["THINKING", "ACCEPTED", "RELEASED"];
export const CHAPTERS: readonly Chapter[] = [
  "Query",
  "Thinking",
  "Options",
  "Acceptance",
  "Build",
  "Approvals",
  "Testing",
  "Verification",
  "Release",
];
export const STATUSES: readonly Status[] = ["info", "running", "waiting", "ok", "fail", "declined", "n/a"];
export const NODE_KINDS: readonly NodeKind[] = [
  "user",
  "orchestrator",
  "verifier",
  "brain",
  "agent",
  "tool",
  "connector",
  "api",
];
export const EVENT_TYPES: readonly EventType[] = [
  "query",
  "mode_change",
  "thinking_step",
  "options_presented",
  "option_selected",
  "restatement",
  "acceptance",
  "handoff",
  "agent_message",
  "tool_call",
  "tool_result",
  "connector_call",
  "connector_result",
  "api_request",
  "api_response",
  "approval_requested",
  "approval_answered",
  "verifier_check",
  "verifier_result",
  "release",
  "error",
];

/** A node in the registry (nodes.json). */
export interface Node {
  id: string;
  kind: NodeKind;
  label: string;
  layer: "gate" | "control_room";
  /** Control-room nodes only. */
  stage?: "A" | "B";
  /** Brains/agents only, display text. */
  model?: string;
  /** Connectors only: shown as a locked chip, never a value. */
  credential?: "vault";
}

export type ThinkingStepName = "read" | "analyze" | "inspect" | "dissect";
export const THINKING_STEPS: readonly ThinkingStepName[] = ["read", "analyze", "inspect", "dissect"];

export interface OptionCard {
  id: string;
  title: string;
  reasoning: string;
  sources: string[];
}

export interface DissectPart {
  text: string;
  known: boolean;
}

/** Payload shape for each event type. */
export interface PayloadMap {
  query: { queryId: string; text: string; submittedBy: string };
  mode_change: { from: Mode; to: Mode };
  thinking_step: {
    step: ThinkingStepName;
    items?: string[];
    inRecord?: string[];
    notInRecord?: string[];
    parts?: DissectPart[];
  };
  options_presented: { options: OptionCard[] };
  option_selected: { optionId: string };
  restatement: { restatementId: string; optionId: string; text: string; revision: number };
  acceptance: { restatementId: string; decision: "approved" | "declined"; by: string };
  handoff: { stage: "A" | "B"; to: string };
  agent_message: { text: string };
  tool_call: { tool: string; input?: string; output?: string };
  tool_result: { tool: string; input?: string; output?: string };
  connector_call: { connector: string; action: string; result?: string };
  connector_result: { connector: string; action: string; result?: string };
  api_request: { endpoint: string; method: string; code?: number; attempt: number };
  api_response: { endpoint: string; method: string; code?: number; attempt: number };
  approval_requested: { approvalId: string; action: string; target: string; requestedBy: string };
  approval_answered: { approvalId: string; decision: "approved" | "declined"; by: string };
  verifier_check: { verifierId: string; checking: string };
  verifier_result: { verifierId: string; result: "pass" | "fail" | "n/a"; evidence: string };
  release: { stage: "B"; summary: string };
  error: { code: string; message: string; recoverable: boolean };
}

export type Payload = PayloadMap[EventType];

/** One event in scenario.json (or from a live stream). */
export interface ReplayEvent {
  /** "e001", "e002", ... */
  id: string;
  /** ms offset from the start of the session; strictly increasing. */
  t: number;
  type: EventType;
  /** Node id. */
  from: string;
  /** Node id (same id as `from` for self-events). */
  to: string;
  chapter: Chapter;
  /** The mode AFTER this event. */
  mode: Mode;
  status: Status;
  /** Technical line, <= 80 chars. */
  summary: string;
  /** Plain-language line, <= 140 chars. The only source of narration. */
  narrative: string;
  payload?: Payload;
}

/** Typed payload accessor: returns the payload only if the event has the given type. */
export function payloadOf<T extends EventType>(e: ReplayEvent | undefined, type: T): PayloadMap[T] | undefined {
  if (!e || e.type !== type) return undefined;
  return e.payload as PayloadMap[T] | undefined;
}
