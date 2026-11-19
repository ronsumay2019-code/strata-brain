import type { Node, ReplayEvent } from "../types/events";
import { fmtTime, type ViewState } from "../state/derive";
import { NodeCard } from "./NodeCard";
import { edgeView, nodeFlags } from "./roomModel";
import { useSize } from "./useSize";

interface Props {
  allNodes: Node[];
  state: ViewState;
  events: ReplayEvent[];
  reducedMotion: boolean;
  selectedId?: string;
  onSelect: (s: { type: "node" | "event"; id: string }) => void;
  onSeek: (i: number) => void;
}

const LANES: { key: string; title: string; kinds: Node["kind"][] }[] = [
  { key: "gate", title: "Outside Gate", kinds: ["user", "orchestrator", "verifier"] },
  { key: "brain", title: "Brains", kinds: ["brain"] },
  { key: "agent", title: "Agents", kinds: ["agent"] },
  { key: "tool", title: "Tools", kinds: ["tool"] },
  { key: "connector", title: "Connectors", kinds: ["connector"] },
  { key: "api", title: "APIs", kinds: ["api"] },
];

const ROW = 30;
const LANE_PAD = 12;
const BAND = 30; // the Gate bar band between Layer 1 (Outside Gate lane) and Layer 2
const HEAD_W = 252;
const COLS = 12;
const FUTURE = 2;

/**
 * Direction 2 (Mission Board): swimlane flow. One lane per layer, one row per node, time left to right.
 * Each event is an arrow between node rows in its own column (a sideways sequence diagram).
 * The Gate bar band separates Layer 1 from Layer 2; every crossing arrow passes through it.
 */
export function FlowLanes({ allNodes, state, events, reducedMotion, selectedId, onSelect, onSeek }: Props) {
  const [ref, size] = useSize<HTMLDivElement>();
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const rows = new Map<string, number>(); // node id -> y center
  const lanes: { key: string; title: string; y: number; h: number; nodes: Node[] }[] = [];
  let y = 0;
  let bandY = 0;
  for (const lane of LANES) {
    const ns = allNodes.filter((n) => lane.kinds.includes(n.kind));
    const h = ns.length * ROW + LANE_PAD * 2;
    ns.forEach((n, i) => rows.set(n.id, y + LANE_PAD + i * ROW + ROW / 2));
    lanes.push({ key: lane.key, title: lane.title, y, h, nodes: ns });
    y += h;
    if (lane.key === "gate") {
      bandY = y;
      y += BAND;
    }
  }
  const totalH = y;
  const flowW = Math.max(0, size.width - HEAD_W);
  const colW = flowW / COLS;
  const start = Math.max(0, Math.min(state.cursor - (COLS - 1 - FUTURE), events.length - COLS));
  const visible = events.slice(start, start + COLS);
  const current = events[state.cursor];
  const currentView = current ? edgeView(current, state.cursor, events, byId) : undefined;
  const say = (e: ReplayEvent) =>
    e.type === "agent_message" && e.from === e.to && byId.get(e.from)?.kind === "brain" ? (e.payload as { text?: string })?.text : undefined;

  return (
    <div className="flow" ref={ref}>
      <div className="flow-inner" style={{ height: totalH + 28 }}>
        {/* lane headers with node chips */}
        <div className="flow-heads" style={{ width: HEAD_W }}>
          {lanes.map((l) => (
            <div key={l.key} className={`lane-head lane-${l.key}`} style={{ top: l.y, height: l.h }}>
              <span className="lane-title">{l.title}</span>
              <div className="lane-nodes">
                {l.nodes.map((n) => (
                  <NodeCard
                    key={n.id}
                    node={n}
                    state={state}
                    flags={nodeFlags(n, state, events)}
                    compact
                    selected={selectedId === n.id}
                    onSelect={onSelect}
                    style={{ height: ROW - 4 }}
                  />
                ))}
              </div>
            </div>
          ))}
          <div
            className={`lane-gateband ${state.gate.hold ? "is-hold" : ""} ${currentView?.crossing ? "is-crossing" : ""}`}
            style={{ top: bandY, height: BAND }}
          >
            <span className="lane-gateband-title">Gate bar</span>
            <span className="small">
              {state.gate.metCount}/6 · {state.gate.hold ? "HOLD" : state.gate.releaseOpen ? "release open" : "building open"}
            </span>
          </div>
        </div>

        {size.width > 0 && (
          <svg className="flow-svg" width={flowW} height={totalH + 28} style={{ left: HEAD_W }} aria-hidden="true">
            <defs>
              {(["message", "call", "result", "read", "approval", "verify", "error", "handoff", "release"] as const).map((k) => (
                <marker key={k} id={`farrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 10 5 0 10z" className={`arrowhead edge-${k}`} />
                </marker>
              ))}
            </defs>
            {lanes.map((l, i) => (
              <rect key={l.key} x={0} y={l.y} width={flowW} height={l.h} className={`lane-bg ${i % 2 ? "is-odd" : ""}`} />
            ))}
            {[...rows.entries()].map(([id, ry]) => (
              <line key={id} x1={0} x2={flowW} y1={ry} y2={ry} className="lifeline" />
            ))}
            {/* mode bands behind the columns */}
            {visible.map((e, i) => (
              <rect key={e.id} x={i * colW} y={0} width={colW} height={totalH} className={`col-band mode-band-${e.mode.toLowerCase()}`} />
            ))}
            {/* the Gate bar band: the only crossing point between the layers */}
            <rect x={0} y={bandY} width={flowW} height={BAND} className={`gateband ${state.gate.hold ? "is-hold" : ""} ${currentView?.crossing ? "is-crossing" : ""}`} />
            {visible.map((e, i) => {
              const idx = start + i;
              const x = i * colW + colW / 2;
              const y1 = rows.get(e.from) ?? 0;
              const y2 = rows.get(e.to) ?? 0;
              const view = edgeView(e, idx, events, byId);
              const kind = view.kind;
              const future = idx > state.cursor;
              const isCurrent = idx === state.cursor;
              const dir = y2 >= y1 ? 1 : -1;
              const text = say(e);
              // blocked crossing: stub from the Layer 2 end that stops at the Gate bar band
              const inner = byId.get(e.from)?.layer === "gate" ? y2 : y1;
              const stopY = bandY + BAND + 2;
              return (
                <g
                  key={e.id}
                  className={`flow-event ${future ? "is-future" : ""} ${isCurrent ? "is-current" : ""} ${view.crossing ? `crossing-${view.crossing}` : ""}`}
                  onClick={() => (future ? onSeek(idx) : onSelect({ type: "event", id: e.id }))}
                >
                  {isCurrent && <rect x={i * colW + 2} y={0} width={colW - 4} height={totalH} className="col-current" />}
                  {e.from === e.to ? (
                    <circle cx={x} cy={y1} r={7} className={`edge edge-${kind} self-mark`} />
                  ) : view.blocked ? (
                    <>
                      <circle cx={x} cy={inner} r={3.5} className={`edge-dot edge-${kind}`} />
                      <line x1={x} y1={inner - 4} x2={x} y2={stopY} className={`edge edge-${kind} edge-blocked`} />
                      <line x1={x - 9} x2={x + 9} y1={stopY} y2={stopY} className="edge-blocked-bar" />
                    </>
                  ) : (
                    <>
                      <circle cx={x} cy={y1} r={3.5} className={`edge-dot edge-${kind}`} />
                      <line
                        x1={x}
                        y1={y1 + dir * 4}
                        x2={x}
                        y2={y2 - dir * 6}
                        className={`edge edge-${kind} ${isCurrent && !reducedMotion ? "is-flowing" : ""}`}
                        markerEnd={`url(#farrow-${kind})`}
                      />
                    </>
                  )}
                  {view.crossing && !view.blocked && (
                    <circle cx={x} cy={bandY + BAND / 2} r={4} className={`gate-cross-dot crossing-${view.crossing}`} />
                  )}
                  {text && !future && (
                    <text x={x + 10} y={y1 + 4} className="flow-say">
                      “{text}”
                    </text>
                  )}
                  {kind === "error" && (
                    <g className="edge-x" transform={`translate(${x} ${(y1 + y2) / 2})`}>
                      <circle r="7" />
                      <path d="M-3 -3 3 3M3 -3 -3 3" />
                    </g>
                  )}
                  <text x={x} y={totalH + 12} textAnchor="middle" className="flow-col-id">
                    {e.id}
                  </text>
                  <text x={x} y={totalH + 24} textAnchor="middle" className="flow-col-t">
                    {fmtTime(e.t)}
                  </text>
                  <rect x={i * colW} y={0} width={colW} height={totalH} className="flow-hit">
                    <title>
                      {e.id} {e.type}: {e.summary}
                      {view.crossing ? ` (crosses the Gate bar: ${view.crossing} traffic${view.blocked ? ", blocked" : ""})` : ""}
                    </title>
                  </rect>
                </g>
              );
            })}
            <text x={6} y={bandY + BAND / 2 + 4} className="gateband-label" pointerEvents="none">
              {state.gate.hold ? "GATE BAR · HOLD · No build crosses · mock replay" : `GATE BAR · ${state.gate.metCount}/6 met · mock replay`}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
