import type { Node, NodeKind, ReplayEvent } from "../types/events";
import { edgeKind, type EdgeKind, type ViewState } from "../state/derive";

export interface GatePort {
  id: string;
  label: string;
  x: number; // 0..1 across the room
}

/** Where gate-layer nodes attach to the Control Room (top edge of the VM window). */
export const GATE_PORTS: GatePort[] = [
  { id: "user", label: "User · Approval inbox", x: 0.16 },
  { id: "orchestrator", label: "Orchestrator", x: 0.5 },
  { id: "verifiers", label: "Verifiers", x: 0.84 },
];

export function portFor(node: Node | undefined): string | undefined {
  if (!node || node.layer !== "gate") return undefined;
  if (node.kind === "verifier") return "verifiers";
  return node.id;
}

export const KIND_ORDER: NodeKind[] = ["brain", "agent", "tool", "connector", "api"];
export const KIND_TITLE: Record<string, string> = {
  brain: "Brains",
  agent: "Agents",
  tool: "Tools",
  connector: "Connectors",
  api: "APIs",
};

export interface VisibleEdge {
  event: ReplayEvent;
  index: number;
  age: number; // 0 = current event
  kind: EdgeKind;
}

/** The most recent `window` events that draw an edge inside the Control Room. */
export function visibleEdges(events: ReplayEvent[], cursor: number, byId: Map<string, Node>, window = 6): VisibleEdge[] {
  const out: VisibleEdge[] = [];
  for (let i = cursor; i >= 0 && out.length < window; i--) {
    const e = events[i];
    if (e.from === e.to) continue;
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    if (a.layer === "gate" && b.layer === "gate") continue;
    if (portFor(a) && portFor(a) === portFor(b)) continue;
    out.push({ event: e, index: i, age: cursor - i, kind: edgeKind(e) });
  }
  return out;
}

export interface NodeFlags {
  dim: boolean;
  dormant: boolean;
  active: boolean;
  paused: boolean;
  failed: boolean;
  locked: boolean;
  waking: boolean;
  selfPulse: boolean;
}

export function nodeFlags(n: Node, state: ViewState, events: ReplayEvent[]): NodeFlags {
  const cur = state.current;
  const rt = state.runtime[n.id];
  const isBrainish = n.kind === "brain" || n.kind === "agent";
  let dim = false;
  if (state.mode === "THINKING") {
    if (n.id !== "brain-governing") {
      // during THINKING only the Governing brain is active; resources it read stay lit
      const readHere = events
        .slice(0, state.cursor + 1)
        .some((e) => e.mode === "THINKING" && (e.from === n.id || e.to === n.id));
      dim = isBrainish || !readHere;
    }
  }
  const locked = n.stage === "B" && state.stage !== "B";
  return {
    dim: dim || locked,
    dormant: isBrainish && state.chips[n.id] === "dormant",
    active: !!cur && (cur.from === n.id || cur.to === n.id),
    paused: !!rt?.paused,
    failed: !!rt?.failed,
    locked,
    waking: state.wokenNow.includes(n.id),
    selfPulse: !!cur && cur.from === n.id && cur.to === n.id,
  };
}

export function flagClasses(f: NodeFlags): string {
  return [
    f.dim && "is-dim",
    f.dormant && "is-dormant",
    f.active && "is-active",
    f.paused && "is-paused",
    f.failed && "is-failed",
    f.locked && "is-locked",
    f.waking && "is-waking",
    f.selfPulse && "is-self",
  ]
    .filter(Boolean)
    .join(" ");
}
