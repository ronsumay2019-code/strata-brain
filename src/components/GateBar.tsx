import type { Node, ReplayEvent } from "../types/events";
import { GATE_FORMULA, HOLD_TEXT, crossesGate, crossingBlocked, crossingTraffic, type GateState } from "../state/gate";
import { GATE_PORTS, portFor } from "./roomModel";

interface Props {
  gate: GateState;
  current?: ReplayEvent;
  nodes: Node[];
  onSelectEvent: (id: string) => void;
}

/** Display only: the Gate's detail text keeps its recorded wording; the per-item replay note is shown once, on the scenario. */
const clean = (d: string) => d.replace(/\s*Mock replay\.$/, "");

const TRAFFIC_LABEL = { thinking: "thinking traffic (read-only)", build: "build traffic", release: "release traffic" } as const;

/**
 * The Gate bar: the only crossing point between Layer 1 (Outside Gate) and Layer 2 (Control Room).
 * Two-sided: entering Building needs Restate + Human Approved; release needs all 6 categories.
 */
export function GateBar({ gate, current, nodes, onSelectEvent }: Props) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const crossing = current && crossesGate(current, byId) ? current : undefined;
  const traffic = crossing ? crossingTraffic(crossing) : undefined;
  const blocked = crossing && traffic ? crossingBlocked(traffic, gate) : false;
  const gateEnd = crossing ? (byId.get(crossing.from)?.layer === "gate" ? crossing.from : crossing.to) : undefined;
  const activePort = gateEnd ? portFor(byId.get(gateEnd)) : undefined;
  const byKey = Object.fromEntries(gate.categories.map((c) => [c.key, c]));

  return (
    <section
      className={`gatebar ${gate.hold ? "is-hold" : "is-open"} ${crossing ? "is-crossing" : ""} ${gate.releaseOpen ? "is-release-open" : ""}`}
      aria-label="Gate bar: the only crossing point between Layer 1 and Layer 2"
      data-testid="gate-bar"
    >
      <div className="gatebar-row gatebar-head">
        <span className="gatebar-count" aria-label={`Gate ${gate.metCount} of 6 met`}>
          Gate {gate.metCount}/6
        </span>
        {gate.hold ? (
          <span className="hold-badge" role="status">
            HOLD · {HOLD_TEXT}
          </span>
        ) : (
          <span className="open-badge" role="status">
            {gate.releaseOpen ? "Release open" : "Building open"}
          </span>
        )}
        <span className="gatebar-formula sr-only">{GATE_FORMULA}</span>
      </div>

      <ol className="gatebar-cats" aria-label="Gate categories at the current replay point">
        {gate.categories.map((c) => (
          <li key={c.key} className={`gate-cat ${c.met ? "is-met" : "is-unmet"}`} data-cat={c.key}>
            <span className="gate-cat-head">
              <span className="gate-cat-mark" aria-hidden="true">
                {c.met ? "✓" : "○"}
              </span>
              <span className="gate-cat-label">{c.label}</span>
              <span className="gate-cat-state small">{c.met ? "met" : "not met"}</span>
            </span>
            {c.eventId ? (
              <button type="button" className="gate-cat-detail link-btn small" onClick={() => onSelectEvent(c.eventId!)} title={clean(c.detail)}>
                {clean(c.detail)}
              </button>
            ) : (
              <span className="gate-cat-detail small" title={clean(c.detail)}>
                {clean(c.detail)}
              </span>
            )}
          </li>
        ))}
      </ol>

      <div className="gatebar-row gatebar-sides">
        <span className={`gate-side ${gate.buildOpen ? "is-open" : "is-closed"}`}>
          <span className="gate-side-name">To enter Building</span> = Restate + Human Approved:{" "}
          <strong>{gate.buildOpen ? "open" : `HOLD (${HOLD_TEXT})`}</strong>
          <span className="small muted">
            {" "}
            ({[byKey.restate, byKey.approved].filter((c) => c?.met).length}/2)
          </span>
        </span>
        <span className={`gate-side ${gate.releaseOpen ? "is-open" : "is-closed"}`}>
          <span className="gate-side-name">To release</span> = all 6: <strong>{gate.releaseOpen ? "open" : `blocked (${gate.metCount}/6)`}</strong>
        </span>
        <span className="gate-crossing small" aria-live="polite">
          {crossing && traffic ? (
            <>
              Crossing now: <span className="mono">{crossing.id}</span> {crossing.type} · {TRAFFIC_LABEL[traffic]} ·{" "}
              <strong>{blocked ? "blocked at the Gate" : "passes the Gate"}</strong>
            </>
          ) : (
            <span className="muted">Nothing is crossing the Gate at this event.</span>
          )}
        </span>
      </div>

      <div className="gatebar-ports" aria-label="Crossing points">
        {GATE_PORTS.map((p) => (
          <span key={p.id} className={`gate-port ${activePort === p.id ? `is-active traffic-${traffic}${blocked ? " is-blocked" : ""}` : ""}`} style={{ left: `${p.x * 100}%` }}>
            <span className="gate-port-dot" aria-hidden="true" />
            <span className="gate-port-label small">⇅ {p.label}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
