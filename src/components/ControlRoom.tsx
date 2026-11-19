import sessionJson from "../data/session.json";
import type { Node, ReplayEvent } from "../types/events";
import { EDGE_KIND_LABEL, fmtTime, type EdgeKind, type ViewState } from "../state/derive";
import { FlowLanes } from "./FlowLanes";
import { Graph } from "./Graph";

const session = sessionJson as {
  sessionId: string;
  title: string;
  stageLabels: Record<"A" | "B", string>;
  budgetUsd: number;
  spendNote: string;
};

interface Props {
  direction: number;
  nodes: Node[];
  state: ViewState;
  events: ReplayEvent[];
  reducedMotion: boolean;
  selectedId?: string;
  onSelect: (s: { type: "node" | "event"; id: string }) => void;
  onSeek: (i: number) => void;
}

export function ControlRoom({ direction, nodes, state, events, reducedMotion, selectedId, onSelect, onSeek }: Props) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const room = nodes.filter((n) => n.layer === "control_room");
  const spendPct = Math.min(100, (state.spendUsd / session.budgetUsd) * 100);
  const builder = byId.get("brain-builder")?.label ?? "Builder";
  return (
    <section className={`vm-window ${state.handoffStage ? `is-handoff handoff-${state.handoffStage}` : ""}`} aria-label="Layer 2: Virtual Machine Control Room">
      <div className="vm-titlebar">
        <span className="vm-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="vm-title">
          <span className="layer-tag">Layer 2</span> {session.title} <span className="mock-tag">mock replay</span>
        </span>
        <span className="vm-meta mono">session {session.sessionId}</span>
        <span className="vm-stages" aria-label="Stage">
          {(["A", "B"] as const).map((s) => (
            <span key={s} className={`stage-badge stage-${s} ${state.stage === s ? "is-on" : ""} ${state.handoffStage === s ? "is-lighting" : ""}`}>
              {session.stageLabels[s]}
            </span>
          ))}
        </span>
        <span className="vm-meta mono" title="Elapsed session time">
          ⏱ {fmtTime(state.elapsedMs)}
        </span>
        <span className="spend" title={session.spendNote}>
          <span className="spend-label small">spend (mock)</span>
          <span className="spend-track" aria-hidden="true">
            <span className="spend-fill" style={{ width: `${spendPct}%` }} />
          </span>
          <span className="mono small">
            ${state.spendUsd.toFixed(2)} / ${session.budgetUsd.toFixed(2)}
          </span>
        </span>
      </div>

      {state.handoffStage && (
        <div className="handoff-banner" role="status">
          <span className="handoff-beam" aria-hidden="true" />
          {state.handoffStage === "A"
            ? `Handoff: restatement approved → ${builder} wakes in Stage A (build-test)`
            : "Handoff: verified work moves to Stage B (live)"}
        </div>
      )}
      {state.mode === "THINKING" && state.current && (
        <div className="room-note small">
          Thinking mode: only the Governing brain is active. Read-only edges, no write calls. {state.gate.hold ? "Gate: HOLD (No build crosses)." : ""}
        </div>
      )}

      <div className="vm-body">
        {direction === 2 ? (
          <FlowLanes allNodes={nodes} state={state} events={events} reducedMotion={reducedMotion} selectedId={selectedId} onSelect={onSelect} onSeek={onSeek} />
        ) : (
          <Graph
            nodes={room}
            byId={byId}
            state={state}
            events={events}
            layout={direction === 3 ? "radial" : "columns"}
            reducedMotion={reducedMotion}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        )}
      </div>
      <Legend />
    </section>
  );
}

function Legend() {
  const kinds: EdgeKind[] = ["message", "call", "result", "read", "approval", "verify", "handoff", "release", "error"];
  return (
    <ul className="legend" aria-label="Edge legend">
      {kinds.map((k) => (
        <li key={k}>
          <svg width="28" height="10" aria-hidden="true">
            <line x1="1" x2="27" y1="5" y2="5" className={`edge edge-${k}`} />
          </svg>
          {EDGE_KIND_LABEL[k]}
        </li>
      ))}
      <li>
        <svg width="28" height="10" aria-hidden="true">
          <line x1="1" x2="18" y1="5" y2="5" className="edge edge-message edge-blocked" />
          <line x1="19" x2="19" y1="0" y2="10" className="edge-blocked-bar" />
        </svg>
        Blocked at the Gate bar
      </li>
    </ul>
  );
}
