import type { Node, ReplayEvent } from "../types/events";
import { edgeKind, fmtTime, type ViewState } from "../state/derive";
import { NodeCard } from "./NodeCard";
import { nodeFlags } from "./roomModel";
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
const HEAD_W = 252;
const COLS = 12;
const FUTURE = 2;

/**
 * Direction 2: swimlane flow. One lane per layer, one row per node, time left to right.
 * Each event is an arrow between node rows in its own column (a sideways sequence diagram).
 */
export function FlowLanes({ allNodes, state, events, reducedMotion, selectedId, onSelect, onSeek }: Props) {
  const [ref, size] = useSize<HTMLDivElement>();
  const rows = new Map<string, number>(); // node id -> y center
  const lanes: { key: string; title: string; y: number; h: number; nodes: Node[] }[] = [];
  let y = 0;
  for (const lane of LANES) {
    const ns = allNodes.filter((n) => lane.kinds.includes(n.kind));
    const h = ns.length * ROW + LANE_PAD * 2;
    ns.forEach((n, i) => rows.set(n.id, y + LANE_PAD + i * ROW + ROW / 2));
    lanes.push({ key: lane.key, title: lane.title, y, h, nodes: ns });
    y += h;
  }
  const totalH = y;
  const flowW = Math.max(0, size.width - HEAD_W);
  const colW = flowW / COLS;
  const start = Math.max(0, Math.min(state.cursor - (COLS - 1 - FUTURE), events.length - COLS));
  const visible = events.slice(start, start + COLS);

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
        </div>

        {size.width > 0 && (
          <svg className="flow-svg" width={flowW} height={totalH + 28} style={{ left: HEAD_W }} aria-hidden="true">
            <defs>
              {(["message", "call", "result", "read", "approval", "verify", "error", "handoff"] as const).map((k) => (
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
            {visible.map((e, i) => {
              const idx = start + i;
              const x = i * colW + colW / 2;
              const y1 = rows.get(e.from) ?? 0;
              const y2 = rows.get(e.to) ?? 0;
              const kind = edgeKind(e);
              const future = idx > state.cursor;
              const current = idx === state.cursor;
              const dir = y2 >= y1 ? 1 : -1;
              return (
                <g
                  key={e.id}
                  className={`flow-event ${future ? "is-future" : ""} ${current ? "is-current" : ""}`}
                  onClick={() => (future ? onSeek(idx) : onSelect({ type: "event", id: e.id }))}
                >
                  {current && <rect x={i * colW + 2} y={0} width={colW - 4} height={totalH} className="col-current" />}
                  {e.from === e.to ? (
                    <circle cx={x} cy={y1} r={7} className={`edge edge-${kind} self-mark`} />
                  ) : (
                    <>
                      <circle cx={x} cy={y1} r={3.5} className={`edge-dot edge-${kind}`} />
                      <line
                        x1={x}
                        y1={y1 + dir * 4}
                        x2={x}
                        y2={y2 - dir * 6}
                        className={`edge edge-${kind} ${current && !reducedMotion ? "is-flowing" : ""}`}
                        markerEnd={`url(#farrow-${kind})`}
                      />
                    </>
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
                    </title>
                  </rect>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
