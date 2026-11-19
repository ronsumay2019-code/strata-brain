import type { Node, ReplayEvent } from "../types/events";
import { EDGE_KIND_LABEL, type ViewState } from "../state/derive";
import { NodeCard } from "./NodeCard";
import { GATE_PORTS, KIND_ORDER, KIND_TITLE, nodeFlags, portFor, visibleEdges, type VisibleEdge } from "./roomModel";
import { useSize } from "./useSize";

type Layout = "columns" | "radial";

interface Props {
  nodes: Node[]; // control-room nodes
  byId: Map<string, Node>;
  state: ViewState;
  events: ReplayEvent[];
  layout: Layout;
  reducedMotion: boolean;
  selectedId?: string;
  onSelect: (s: { type: "node" | "event"; id: string }) => void;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PORT_Y = 18;

/** Node-and-edge view of the Control Room (Direction 1: columns, Direction 3: radial stage map). */
export function Graph({ nodes, byId, state, events, layout, reducedMotion, selectedId, onSelect }: Props) {
  const [ref, size] = useSize<HTMLDivElement>();
  const W = size.width;
  const H = size.height;
  const boxes = W > 0 ? (layout === "columns" ? columnLayout(nodes, W, H) : radialLayout(nodes, W, H)) : new Map<string, Box>();
  const ports = new Map(GATE_PORTS.map((p) => [p.id, { x: p.x * W, y: PORT_Y, w: 10, h: 10 }]));
  const anchor = (id: string): Box | undefined => {
    const n = byId.get(id);
    const port = portFor(n);
    return port ? ports.get(port) : boxes.get(id);
  };

  const edges = W > 0 ? visibleEdges(events, state.cursor, byId) : [];
  // Persistent "line up to the Approval inbox" while a node is paused.
  const pausedLines = state.approvals
    .filter((a) => !a.decision)
    .map((a) => ({ from: boxes.get(a.requestedBy), to: ports.get("user"), id: a.approvalId }))
    .filter((x) => x.from && x.to);

  return (
    <div className={`graph graph-${layout}`} ref={ref}>
      {W > 0 && (
        <>
          <svg className="graph-svg" width={W} height={H} aria-hidden="true">
            <defs>
              {(["message", "call", "result", "read", "approval", "verify", "error", "handoff", "release"] as const).map((k) => (
                <marker key={k} id={`arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 10 5 0 10z" className={`arrowhead edge-${k}`} />
                </marker>
              ))}
            </defs>

            {layout === "radial" && <RadialRings W={W} H={H} />}
            {layout === "columns" &&
              KIND_ORDER.map((k, i) => {
                const x = colX(i, W);
                return (
                  <text key={k} x={x} y={H - 6} textAnchor="middle" className="col-label">
                    {KIND_TITLE[k]}
                  </text>
                );
              })}

            {/* gate ports along the top edge */}
            <line x1={8} x2={W - 8} y1={PORT_Y} y2={PORT_Y} className="port-rail" />
            {GATE_PORTS.map((p) => (
              <g key={p.id} className={`port ${state.current && portFor(byId.get(state.current.from)) === p.id ? "is-active" : ""}`}>
                <circle cx={p.x * W} cy={PORT_Y} r={4.5} />
                <text x={p.x * W + 8} y={PORT_Y - 6} className="port-label">
                  ⇅ Gate · {p.label}
                </text>
              </g>
            ))}

            {pausedLines.map((l) => (
              <path key={l.id} d={straight(l.from!, l.to!)} className="edge edge-approval edge-paused" markerEnd="url(#arrow-approval)" />
            ))}

            {[...edges].reverse().map((ve) => (
              <EdgePath key={ve.event.id} ve={ve} a={anchor(ve.event.from)} b={anchor(ve.event.to)} reducedMotion={reducedMotion} onSelect={onSelect} gate={state.gate} />
            ))}
          </svg>

          <CurrentEdgeOverlay W={W} H={H} edge={edges.find((e) => e.age === 0)} anchor={anchor} reducedMotion={reducedMotion} />

          {nodes.map((n) => {
            const b = boxes.get(n.id);
            if (!b) return null;
            return (
              <NodeCard
                key={n.id}
                node={n}
                state={state}
                flags={nodeFlags(n, state, events)}
                compact={layout === "radial"}
                selected={selectedId === n.id}
                onSelect={onSelect}
                say={[...state.brainSays].reverse().find((m) => m.nodeId === n.id)?.text}
                style={{ left: b.x - b.w / 2, top: b.y - b.h / 2, width: b.w, minHeight: b.h }}
              />
            );
          })}
        </>
      )}
    </div>
  );
}

function EdgePath({
  ve,
  a,
  b,
  reducedMotion,
  onSelect,
  gate,
}: {
  ve: VisibleEdge;
  a?: Box;
  b?: Box;
  reducedMotion: boolean;
  onSelect: Props["onSelect"];
  gate: ViewState["gate"];
}) {
  if (!a || !b) return null;
  const current = ve.age === 0;
  const opacity = current ? 1 : Math.max(0.18, 0.75 - ve.age * 0.12);
  if (ve.blocked) {
    // Blocked at the Gate bar: a stub from the Control Room side that stops just below the bar.
    const inner = a.y > b.y ? a : b; // the control-room end (ports sit at the top)
    const port = inner === a ? b : a;
    const stopY = PORT_Y + 26;
    const t = (inner.y - stopY) / Math.max(1, inner.y - port.y);
    const sx = inner.x + (port.x - inner.x) * t;
    const p0 = clip(inner, { x: sx, y: stopY });
    const why = ve.crossing === "release" ? `blocked at Gate: ${gate.metCount}/6` : "blocked at Gate: needs Restate + Human Approved";
    return (
      <g className={`edge-group is-blocked ${current ? "is-current" : ""}`} style={{ opacity }}>
        <path d={`M${p0.x} ${p0.y} L${sx} ${stopY}`} className={`edge edge-${ve.kind} edge-blocked`} />
        <line x1={sx - 10} x2={sx + 10} y1={stopY} y2={stopY} className="edge-blocked-bar" />
        <text x={sx + 12} y={stopY + 4} className="edge-label edge-blocked-label">
          {why}
        </text>
      </g>
    );
  }
  const d = curved(a, b);
  const mid = midpoint(a, b);
  const portEnd = ve.crossing ? (a.y < b.y ? a : b) : undefined;
  return (
    <g className={`edge-group ${current ? "is-current" : ""} ${ve.crossing ? `crossing-${ve.crossing}` : ""}`} style={{ opacity }}>
      {ve.crossing === "thinking" && portEnd && (
        <text x={portEnd.x + 8} y={portEnd.y + 16} className="edge-readonly-tag">
          read-only
        </text>
      )}
      <path d={d} className={`edge edge-${ve.kind} ${current && !reducedMotion ? "is-flowing" : ""}`} markerEnd={`url(#arrow-${ve.kind})`} />
      {ve.kind === "error" && (
        <g className="edge-x" transform={`translate(${mid.x} ${mid.y})`}>
          <circle r="8" />
          <path d="M-3.5 -3.5 3.5 3.5M3.5 -3.5 -3.5 3.5" />
        </g>
      )}
      <path
        d={d}
        className="edge-hit"
        onClick={() => onSelect({ type: "event", id: ve.event.id })}
        style={{ pointerEvents: "stroke" }}
      >
        <title>
          {ve.event.id} {ve.event.type}: {ve.event.summary}
        </title>
      </path>
    </g>
  );
}

/** Label and moving dot for the current edge, drawn above the node cards. */
function CurrentEdgeOverlay({
  W,
  H,
  edge,
  anchor,
  reducedMotion,
}: {
  W: number;
  H: number;
  edge?: VisibleEdge;
  anchor: (id: string) => Box | undefined;
  reducedMotion: boolean;
}) {
  if (!edge) return null;
  const a = anchor(edge.event.from);
  const b = anchor(edge.event.to);
  if (!a || !b) return null;
  const d = curved(a, b);
  const mid = midpoint(a, b);
  return (
    <svg className="graph-overlay" width={W} height={H} aria-hidden="true">
      {!reducedMotion && (
        <circle r="4" className={`edge-dot edge-${edge.kind}`}>
          <animateMotion dur="1.2s" repeatCount="indefinite" path={d} />
        </circle>
      )}
      <text x={mid.x} y={mid.y - 10} textAnchor="middle" className="edge-label">
        {edge.event.type} · {EDGE_KIND_LABEL[edge.kind]}
      </text>
    </svg>
  );
}

// ---------- geometry ----------
function colX(i: number, W: number) {
  const pad = 12;
  return pad + ((i + 0.5) * (W - 2 * pad)) / KIND_ORDER.length;
}

function columnLayout(nodes: Node[], W: number, H: number): Map<string, Box> {
  const m = new Map<string, Box>();
  const w = Math.min(158, (W - 24) / KIND_ORDER.length - 14);
  const h = 62;
  const top = PORT_Y + 30;
  const bottom = H - 24;
  KIND_ORDER.forEach((k, i) => {
    const group = nodes.filter((n) => n.kind === k);
    group.forEach((n, j) => {
      const y = top + ((j + 0.5) * (bottom - top)) / group.length;
      m.set(n.id, { x: colX(i, W), y, w, h });
    });
  });
  return m;
}

function radialLayout(nodes: Node[], W: number, H: number): Map<string, Box> {
  const m = new Map<string, Box>();
  const cx = W / 2;
  const top = PORT_Y + 22;
  const cy = top + (H - top) / 2;
  const R = (H - top) / 2 - 26;
  const w = Math.min(132, W / 7);
  const h = 66;
  const place = (list: Node[], rx: number, ry: number, start: number) =>
    list.forEach((n, i) => {
      const a = start + (i * 2 * Math.PI) / list.length;
      m.set(n.id, { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), w, h });
    });
  const brains = nodes.filter((n) => n.kind === "brain");
  brains.forEach((n, i) => m.set(n.id, { x: cx + (i - (brains.length - 1) / 2) * (w + 14), y: cy, w, h }));
  place(nodes.filter((n) => n.kind === "agent"), W * 0.2, R * 0.48, -Math.PI / 2);
  place(nodes.filter((n) => n.kind === "tool"), W * 0.3, R * 0.74, -Math.PI / 4);
  place(nodes.filter((n) => n.kind === "connector" || n.kind === "api"), W * 0.42, R * 0.98, -Math.PI / 2 + Math.PI / 7);
  relax([...m.values()], W, top, H);
  return m;
}

/** Pushes overlapping boxes apart (keeps the ring arrangement, removes collisions). */
function relax(boxes: Box[], W: number, top: number, H: number) {
  const gap = 8;
  for (let iter = 0; iter < 80; iter++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x);
        const oy = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (ox < oy) {
          const d = (ox / 2) * (a.x <= b.x ? -1 : 1);
          a.x += d;
          b.x -= d;
        } else {
          const d = (oy / 2) * (a.y <= b.y ? -1 : 1);
          a.y += d;
          b.y -= d;
        }
      }
    for (const b of boxes) {
      b.x = Math.min(Math.max(b.x, b.w / 2 + 6), W - b.w / 2 - 6);
      b.y = Math.min(Math.max(b.y, top + b.h / 2 + 4), H - b.h / 2 - 6);
    }
    if (!moved) break;
  }
}

function RadialRings({ W, H }: { W: number; H: number }) {
  const top = PORT_Y + 22;
  const cx = W / 2;
  const cy = top + (H - top) / 2;
  const R = (H - top) / 2 - 26;
  const rings = [
    { rx: W * 0.2, ry: R * 0.48, label: "Agents" },
    { rx: W * 0.3, ry: R * 0.74, label: "Tools" },
    { rx: W * 0.42, ry: R * 0.98, label: "Outside services" },
  ];
  return (
    <g className="rings">
      {rings.map((r) => (
        <g key={r.label}>
          <ellipse cx={cx} cy={cy} rx={r.rx} ry={r.ry} className="ring" />
          <text x={cx} y={cy - r.ry + 13} textAnchor="middle" className="ring-label">
            {r.label}
          </text>
        </g>
      ))}
    </g>
  );
}

function clip(from: Box, toward: { x: number; y: number }) {
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  if (dx === 0 && dy === 0) return { x: from.x, y: from.y };
  const hw = from.w / 2 + 3;
  const hh = from.h / 2 + 3;
  const t = Math.min(dx === 0 ? Infinity : hw / Math.abs(dx), dy === 0 ? Infinity : hh / Math.abs(dy));
  return { x: from.x + dx * Math.min(t, 1), y: from.y + dy * Math.min(t, 1) };
}

function straight(a: Box, b: Box) {
  const p = clip(a, b);
  const q = clip(b, a);
  return `M${p.x} ${p.y} L${q.x} ${q.y}`;
}

function control(a: Box, b: Box) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // perpendicular offset: a call and its result curve on opposite sides
  return { x: mx - dy * 0.14, y: my + dx * 0.14 };
}

function curved(a: Box, b: Box) {
  const c = control(a, b);
  const p = clip(a, c);
  const q = clip(b, c);
  return `M${p.x} ${p.y} Q${c.x} ${c.y} ${q.x} ${q.y}`;
}

function midpoint(a: Box, b: Box) {
  const c = control(a, b);
  const p = clip(a, c);
  const q = clip(b, c);
  return { x: 0.25 * p.x + 0.5 * c.x + 0.25 * q.x, y: 0.25 * p.y + 0.5 * c.y + 0.25 * q.y };
}
