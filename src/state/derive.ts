// Pure derivation of every piece of UI state from events[0..cursor].
// No component keeps its own copy of scenario state; they all read ViewState.

import sessionJson from "../data/session.json";
import {
  payloadOf,
  type Chapter,
  type EventType,
  type Mode,
  type Node,
  type OptionCard,
  type PayloadMap,
  type ReplayEvent,
  type ThinkingStepName,
} from "../types/events";
import { computeGate, type GateState } from "./gate";

export type BrainChip = "dormant" | "thinking" | "building" | "done";
export type VerifierStatus = "idle" | "checking" | "pass" | "fail" | "n/a";
export type LifecycleStep = "Submitted" | "Thinking" | "Options ready" | "Restated" | "Accepted" | "Declined";
export const LIFECYCLE: readonly string[] = ["Submitted", "Thinking", "Options ready", "Restated", "Decision"];

export interface VerifierState {
  id: string;
  label: string;
  status: VerifierStatus;
  checking?: string;
  evidence?: string;
  t?: number;
  eventId?: string;
}

export interface ApprovalState {
  approvalId: string;
  action: string;
  target: string;
  requestedBy: string;
  requestedAt: number;
  requestEventId: string;
  decision?: "approved" | "declined";
  by?: string;
  answeredAt?: number;
  answerEventId?: string;
}

export interface NodeRuntime {
  touched: boolean;
  /** Index of the last event this node took part in. */
  lastIndex: number;
  /** Last call into/out of this node failed and has not recovered yet. */
  failed: boolean;
  /** Waiting on an approval answer. */
  paused: boolean;
}

export interface ViewState {
  cursor: number;
  total: number;
  current?: ReplayEvent;
  mode: Mode;
  /** Mode before the current event (for transition animations). */
  prevMode: Mode;
  chapter?: Chapter;
  query?: PayloadMap["query"] & { t: number; eventId: string };
  lifecycle?: LifecycleStep;
  thinking: {
    steps: Partial<Record<ThinkingStepName, PayloadMap["thinking_step"] & { eventId: string; failed: boolean }>>;
    options?: OptionCard[];
    optionsEventId?: string;
    recommendedOptionId?: string;
    selectedOptionId?: string;
    restatements: (PayloadMap["restatement"] & { eventId: string; decision?: "approved" | "declined"; decisionEventId?: string })[];
    /** 0..6 pipeline steps complete. */
    progress: number;
  };
  orchestratorActivity: string;
  userStatus: string;
  actingNodeId?: string;
  verifiers: VerifierState[];
  approvals: ApprovalState[];
  chips: Record<string, BrainChip>;
  runtime: Record<string, NodeRuntime>;
  stage: "A" | "B" | null;
  spendUsd: number;
  elapsedMs: number;
  /** Set when the current event is a handoff (drives the handoff animation). */
  handoffStage: "A" | "B" | null;
  /** Ids of brain/agent nodes woken by the current event (wake animation). */
  wokenNow: string[];
  released: boolean;
  /** The Gate between Layer 1 and Layer 2 (same computation as the validator). */
  gate: GateState;
  /** Messages a brain sent to itself (its only visible output in THINKING). */
  brainSays: { nodeId: string; text: string; eventId: string }[];
  /** A thinking step failed (for example the record was unreadable). */
  thinkingFailed: boolean;
}

const session = sessionJson as { costUsdByType: Partial<Record<EventType, number>> };

export function deriveState(nodes: Node[], events: ReplayEvent[], cursor: number): ViewState {
  const total = events.length;
  const upto = Math.min(cursor, total - 1);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const isWorker = (id: string) => {
    const k = byId.get(id)?.kind;
    return k === "brain" || k === "agent";
  };

  const chips: Record<string, BrainChip> = {};
  const runtime: Record<string, NodeRuntime> = {};
  for (const n of nodes) {
    if (n.kind === "brain" || n.kind === "agent") chips[n.id] = "dormant";
    runtime[n.id] = { touched: false, lastIndex: -1, failed: false, paused: false };
  }

  const verifiers: VerifierState[] = nodes
    .filter((n) => n.kind === "verifier")
    .map((n) => ({ id: n.id, label: n.label, status: "idle" as VerifierStatus }));
  const verifierById = new Map(verifiers.map((v) => [v.id, v]));

  const state: ViewState = {
    cursor: upto,
    total,
    mode: "THINKING",
    prevMode: "THINKING",
    thinking: { steps: {}, restatements: [], progress: 0 },
    orchestratorActivity: "Idle: waiting for a query",
    userStatus: "No query yet",
    verifiers,
    approvals: [],
    chips,
    runtime,
    stage: null,
    spendUsd: 0,
    elapsedMs: 0,
    handoffStage: null,
    wokenNow: [],
    released: false,
    gate: computeGate(nodes, events, -1),
    brainSays: [],
    thinkingFailed: false,
  };

  for (let i = 0; i <= upto; i++) {
    const e = events[i];
    const isCurrent = i === upto;
    state.prevMode = state.mode;
    const beforeChips = isCurrent ? { ...chips } : undefined;

    // node runtime
    for (const id of new Set([e.from, e.to])) {
      const r = runtime[id];
      if (!r) continue;
      r.touched = true;
      r.lastIndex = i;
    }
    if (e.type === "error") {
      if (runtime[e.from]) runtime[e.from].failed = true;
      if (runtime[e.to]) runtime[e.to].failed = true;
    } else if (e.status === "ok") {
      if (runtime[e.from]) runtime[e.from].failed = false;
      if (runtime[e.to]) runtime[e.to].failed = false;
    }

    // wake brains/agents that take part in work once accepted
    if (state.mode !== "THINKING") {
      for (const id of [e.from, e.to]) if (isWorker(id) && chips[id] === "dormant") chips[id] = "building";
    }

    state.spendUsd += session.costUsdByType[e.type] ?? 0;

    switch (e.type) {
      case "query": {
        const p = payloadOf(e, "query")!;
        state.query = { ...p, t: e.t, eventId: e.id };
        state.lifecycle = "Submitted";
        // a new query resets the thinking state
        state.thinking = { steps: {}, restatements: [], progress: 0 };
        break;
      }
      case "mode_change": {
        const p = payloadOf(e, "mode_change")!;
        if (p.to === "THINKING") {
          for (const id of Object.keys(chips)) chips[id] = "dormant";
          if (chips["brain-governing"] !== undefined) chips["brain-governing"] = "thinking";
        } else if (p.to === "ACCEPTED") {
          if (chips["brain-governing"] !== undefined) chips["brain-governing"] = "done";
        } else if (p.to === "RELEASED") {
          for (const id of Object.keys(chips)) if (chips[id] !== "dormant") chips[id] = "done";
          state.released = true;
        }
        break;
      }
      case "thinking_step": {
        const p = payloadOf(e, "thinking_step")!;
        state.thinking.steps[p.step] = { ...p, eventId: e.id, failed: e.status === "fail" };
        if (e.status === "fail") state.thinkingFailed = true;
        state.lifecycle = "Thinking";
        break;
      }
      case "options_presented": {
        state.thinking.options = payloadOf(e, "options_presented")!.options;
        state.thinking.optionsEventId = e.id;
        state.lifecycle = "Options ready";
        break;
      }
      case "option_selected": {
        const id = payloadOf(e, "option_selected")!.optionId;
        if (!state.thinking.recommendedOptionId && byId.get(e.from)?.kind === "brain") state.thinking.recommendedOptionId = id;
        state.thinking.selectedOptionId = id;
        state.lifecycle = "Options ready";
        break;
      }
      case "restatement": {
        state.thinking.restatements.push({ ...payloadOf(e, "restatement")!, eventId: e.id });
        state.lifecycle = "Restated";
        break;
      }
      case "acceptance": {
        const p = payloadOf(e, "acceptance")!;
        const r = state.thinking.restatements.find((x) => x.restatementId === p.restatementId);
        if (r && !r.decision) {
          r.decision = p.decision;
          r.decisionEventId = e.id;
        }
        state.lifecycle = p.decision === "approved" ? "Accepted" : "Declined";
        break;
      }
      case "handoff": {
        const p = payloadOf(e, "handoff")!;
        state.stage = p.stage;
        if (isWorker(p.to) && chips[p.to] === "dormant") chips[p.to] = "building";
        if (isCurrent) state.handoffStage = p.stage;
        break;
      }
      case "approval_requested": {
        const p = payloadOf(e, "approval_requested")!;
        state.approvals.push({ ...p, requestedAt: e.t, requestEventId: e.id });
        if (runtime[p.requestedBy]) runtime[p.requestedBy].paused = true;
        break;
      }
      case "approval_answered": {
        const p = payloadOf(e, "approval_answered")!;
        const a = state.approvals.find((x) => x.approvalId === p.approvalId);
        if (a) {
          a.decision = p.decision;
          a.by = p.by;
          a.answeredAt = e.t;
          a.answerEventId = e.id;
          if (runtime[a.requestedBy]) runtime[a.requestedBy].paused = false;
        }
        break;
      }
      case "verifier_check": {
        const p = payloadOf(e, "verifier_check")!;
        const v = verifierById.get(p.verifierId);
        if (v) Object.assign(v, { status: "checking", checking: p.checking, t: e.t, eventId: e.id });
        break;
      }
      case "verifier_result": {
        const p = payloadOf(e, "verifier_result")!;
        const v = verifierById.get(p.verifierId);
        if (v) Object.assign(v, { status: p.result, evidence: p.evidence, t: e.t, eventId: e.id });
        break;
      }
      case "agent_message": {
        if (e.from === e.to && byId.get(e.from)?.kind === "brain")
          state.brainSays.push({ nodeId: e.from, text: payloadOf(e, "agent_message")!.text, eventId: e.id });
        break;
      }
      default:
        break;
    }

    state.mode = e.mode;
    state.chapter = e.chapter;
    state.current = e;
    state.elapsedMs = e.t;

    if (isCurrent && beforeChips) {
      state.wokenNow = Object.keys(chips).filter(
        (id) => beforeChips[id] === "dormant" && (chips[id] === "building" || chips[id] === "thinking"),
      );
    }
  }

  state.thinking.progress =
    (["read", "analyze", "inspect", "dissect"] as ThinkingStepName[]).filter((s) => state.thinking.steps[s] && !state.thinking.steps[s]!.failed).length +
    (state.thinking.options ? 1 : 0) +
    (state.thinking.restatements.length ? 1 : 0);

  state.gate = computeGate(nodes, events, upto);
  state.actingNodeId = state.current?.from;
  state.orchestratorActivity = orchestratorActivity(state.current, state);
  state.userStatus = userStatus(state);
  return state;
}

function orchestratorActivity(e: ReplayEvent | undefined, s: ViewState): string {
  if (!e) return "Idle: waiting for a query";
  if (s.thinkingFailed && s.mode === "THINKING") return "Holding: the record could not be read";
  if (s.released && e.type === "agent_message") return "Reporting the release to the user";
  switch (e.type) {
    case "query":
      return "Receiving the query";
    case "options_presented":
    case "option_selected":
      return "Presenting options";
    case "restatement":
      return "Waiting for acceptance";
    case "acceptance":
      if (payloadOf(e, "acceptance")?.decision === "declined") return "Returning to options";
      return e.chapter === "Release" ? "Handing off to live (Stage B)" : "Handing off";
    case "handoff":
      return payloadOf(e, "handoff")?.stage === "B" ? "Handing off to live (Stage B)" : "Handing off to the Builder (Stage A)";
    case "mode_change":
      return s.mode === "THINKING" ? "Receiving the query" : s.mode === "ACCEPTED" ? "Handing off" : "Handing off to live (Stage B)";
    case "release":
      return "Collecting the release result";
    default:
      break;
  }
  if (s.mode === "THINKING") return "Waiting on thinking";
  if (e.chapter === "Verification") return "Collecting verifier results";
  if (e.chapter === "Approvals" && s.approvals.some((a) => !a.decision)) return "Relaying an approval request";
  return "Collecting results";
}

function userStatus(s: ViewState): string {
  const e = s.current;
  if (!e) return "No query yet";
  if (s.thinkingFailed && s.mode === "THINKING") return "On hold: the brain could not read the record";
  const pending = s.approvals.find((a) => !a.decision);
  if (pending) return `Approval needed: ${pending.action}`;
  switch (e.chapter) {
    case "Query":
      return `Submitted ${s.query?.queryId ?? "a query"}`;
    case "Thinking":
      return "Waiting while the Governing brain thinks";
    case "Options":
      return e.type === "restatement" ? "Reading the restatement" : "Reviewing three options";
    case "Acceptance":
      if (s.lifecycle === "Declined") return "Declined; choosing another option";
      if (s.lifecycle === "Accepted") return "Approved; work handed to the Builder";
      return "Deciding on the revised restatement";
    case "Build":
      return "Watching the build in the Control Room";
    case "Approvals":
      return "Answered the approval requests";
    case "Testing":
      return "Waiting for test results";
    case "Verification":
      return e.type === "agent_message" ? "Final decision: release or not" : "Waiting for the three verifiers";
    case "Release":
      return s.released ? "Released to live" : "Gave the final go-ahead";
    default:
      return "";
  }
}

/** Visual category of an edge, used for color and line style. */
export type EdgeKind = "message" | "call" | "result" | "read" | "approval" | "verify" | "error" | "handoff" | "release";

export function edgeKind(e: ReplayEvent): EdgeKind {
  if (e.type === "error" || e.status === "fail") return "error";
  const p = (e.payload ?? {}) as { to?: string; stage?: string };
  if (e.type === "release" || (e.type === "handoff" && p.stage === "B") || (e.type === "mode_change" && p.to === "RELEASED")) return "release";
  if (e.mode === "THINKING" && ["thinking_step", "connector_call", "connector_result", "tool_call", "tool_result"].includes(e.type))
    return "read";
  switch (e.type) {
    case "tool_call":
    case "connector_call":
    case "api_request":
      return "call";
    case "tool_result":
    case "connector_result":
    case "api_response":
      return "result";
    case "approval_requested":
    case "approval_answered":
      return "approval";
    case "verifier_check":
    case "verifier_result":
      return "verify";
    case "handoff":
    case "mode_change":
      return "handoff";
    default:
      return "message";
  }
}

export const EDGE_KIND_LABEL: Record<EdgeKind, string> = {
  message: "Message",
  call: "Call",
  result: "Result",
  read: "Read-only",
  approval: "Approval",
  verify: "Verify",
  error: "Failed",
  handoff: "Handoff / mode",
  release: "Release (6/6)",
};

export function fmtTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Events related to a given event (same correlation id or same node pair). */
export function relatedEvents(e: ReplayEvent, events: ReplayEvent[]): ReplayEvent[] {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  const keys = ["approvalId", "verifierId", "restatementId", "endpoint", "queryId", "connector", "tool"] as const;
  return events.filter((x) => {
    if (x.id === e.id) return false;
    const q = (x.payload ?? {}) as Record<string, unknown>;
    if (keys.some((k) => p[k] !== undefined && q[k] === p[k])) return true;
    return (x.from === e.from && x.to === e.to) || (x.from === e.to && x.to === e.from);
  });
}
