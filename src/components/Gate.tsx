import type { Node, ReplayEvent } from "../types/events";
import { LIFECYCLE, fmtTime, type ViewState } from "../state/derive";
import { ModeChip, StatusChip } from "./Chips";

export type Select = (s: { type: "node" | "event"; id: string }) => void;

interface GateProps {
  state: ViewState;
  nodes: Node[];
  events: ReplayEvent[];
  onSeek: (i: number) => void;
  onSelect: Select;
}

export function Gate({ state, nodes, events, onSeek, onSelect }: GateProps) {
  const label = (id?: string) => nodes.find((n) => n.id === id)?.label ?? id ?? "";
  const pendingApproval = state.approvals.some((a) => !a.decision);
  return (
    <section className="gate" aria-label="Layer 1: Outside Gate">
      <div className="gate-title">
        <span className="layer-tag">Layer 1</span> Outside Gate
        <span className="gate-now" role="status">
          <strong>Now:</strong> {state.userStatus || "No query yet"} · Mode {state.mode} · Gate {state.gate.metCount}/6
          {state.gate.hold ? " · HOLD" : state.released ? " · released" : " · building open"}
        </span>
      </div>
      <div className="gate-grid gate-main">
        <div className="gate-cell gate-user" data-step="Request">
          <UserPanel state={state} label={label} onSelect={onSelect} />
          <OrchestratorCard state={state} onSelect={onSelect} />
        </div>
        <div className="gate-cell gate-query" data-step="Query">
          <QueryCard state={state} label={label} onSeek={onSeek} events={events} />
        </div>
        <div className="gate-cell gate-accept" data-step="Decision">
          <AcceptancePanel state={state} events={events} onSeek={onSeek} />
        </div>
      </div>
      <div className="gate-grid gate-side-row">
        <div className="gate-cell gate-verifiers" data-step="Checks">
          <VerifierCards state={state} onSelect={onSelect} />
        </div>
        <div className={`gate-cell gate-inbox ${pendingApproval ? "has-pending" : ""}`} data-step="Inbox" id="approval-inbox">
          <ApprovalInbox state={state} label={label} events={events} onSeek={onSeek} />
        </div>
      </div>
    </section>
  );
}

function UserPanel({ state, label, onSelect }: { state: ViewState; label: (id?: string) => string; onSelect: Select }) {
  return (
    <div className="card user-panel">
      <div className="card-head">
        <h2 className="card-title">User</h2>
        <button type="button" className="link-btn" onClick={() => onSelect({ type: "node", id: "user" })}>
          {label("user")}
        </button>
      </div>
      <div className="kv">
        <span className="k">Acting now</span>
        <span className="v mono">{state.actingNodeId ? label(state.actingNodeId) : "nobody yet"}</span>
      </div>
      <div className="kv">
        <span className="k">Status</span>
        <span className="v status-line">{state.userStatus}</span>
      </div>
    </div>
  );
}

function OrchestratorCard({ state, onSelect }: { state: ViewState; onSelect: Select }) {
  return (
    <div className="card orch-card">
      <div className="card-head">
        <h2 className="card-title">Orchestrator</h2>
        <button type="button" className="link-btn" onClick={() => onSelect({ type: "node", id: "orchestrator" })}>
          details
        </button>
      </div>
      <div className="orch-activity">
        <span className="pulse-dot" aria-hidden="true" />
        {state.orchestratorActivity}
      </div>
    </div>
  );
}

function QueryCard({
  state,
  label,
  onSeek,
  events,
}: {
  state: ViewState;
  label: (id?: string) => string;
  onSeek: (i: number) => void;
  events: ReplayEvent[];
}) {
  const q = state.query;
  const lc = state.lifecycle;
  const currentIdx = !lc ? -1 : lc === "Accepted" || lc === "Declined" ? 4 : LIFECYCLE.indexOf(lc);
  return (
    <div className="card query-card">
      <div className="card-head">
        <h2 className="card-title">Query</h2>
        {q && (
          <button type="button" className="link-btn mono" onClick={() => onSeek(events.findIndex((e) => e.id === q.eventId))}>
            {q.queryId}
          </button>
        )}
      </div>
      {q ? (
        <>
          <p className="query-text">“{q.text}”</p>
          <div className="query-meta">
            <span>by {label(q.submittedBy)}</span>
            <span className="mono">t+{fmtTime(q.t)}</span>
          </div>
        </>
      ) : (
        <p className="muted">No query yet.</p>
      )}
      <ol className="lifecycle" aria-label="Query lifecycle">
        {LIFECYCLE.map((step, i) => {
          const name = i === 4 ? (lc === "Declined" ? "Declined" : lc === "Accepted" ? "Accepted" : "Accepted / Declined") : step;
          const cls = i < currentIdx ? "is-past" : i === currentIdx ? "is-current" : "";
          const tone = i === 4 && lc === "Declined" ? "tone-wait" : i === 4 && lc === "Accepted" ? "tone-ok" : "";
          return (
            <li key={step} className={`lc-step ${cls} ${tone}`} aria-current={i === currentIdx ? "step" : undefined}>
              {name}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function AcceptancePanel({ state, events, onSeek }: { state: ViewState; events: ReplayEvent[]; onSeek: (i: number) => void }) {
  const { options, selectedOptionId, recommendedOptionId, restatements } = state.thinking;
  const latest = restatements[restatements.length - 1];
  // The recorded decision for the latest restatement (from the full log, so the buttons can jump to it).
  const recordedIdx = latest
    ? events.findIndex(
        (e) => e.type === "acceptance" && (e.payload as { restatementId?: string })?.restatementId === latest.restatementId,
      )
    : -1;
  const recorded = recordedIdx >= 0 ? (events[recordedIdx].payload as { decision: "approved" | "declined" }).decision : undefined;
  const decidedNow = latest?.decision;

  return (
    <div className="card accept-card">
      <div className="card-head">
        <h2 className="card-title">Acceptance</h2>
        <ModeChip mode={state.mode} small />
      </div>
      {options ? (
        <ul className="opt-row" aria-label="Three options">
          {options.map((o, i) => (
            <li key={o.id} className={`opt-mini ${o.id === selectedOptionId ? "is-selected" : ""}`}>
              <span className="opt-letter mono">{String.fromCharCode(65 + i)}</span>
              <span className="opt-title">{o.title}</span>
              <span className="opt-tags">
                {o.id === selectedOptionId && <span className="tag tag-selected">✓ selected</span>}
                {o.id === recommendedOptionId && <span className="tag">recommended</span>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">The three options appear here when thinking is done.</p>
      )}
      {latest ? (
        <div className="restatement">
          <div className="restatement-head">
            <span className="mono">
              {latest.restatementId} · rev {latest.revision}
            </span>
            {decidedNow && <StatusChip status={decidedNow === "approved" ? "ok" : "declined"} />}
            {restatements.length > 1 && <span className="muted small">{restatements.length - 1} earlier revision</span>}
          </div>
          <p className="restatement-text">{latest.text}</p>
        </div>
      ) : (
        options && <p className="muted">Waiting for the restatement…</p>
      )}
      <div className="decision-row">
        <button
          type="button"
          className={`btn btn-approve ${decidedNow === "approved" ? "is-pressed" : ""}`}
          aria-pressed={decidedNow === "approved"}
          disabled={!latest || recorded !== "approved"}
          onClick={() => onSeek(recordedIdx)}
          title="Replay mode: jumps to the recorded decision"
        >
          Approve
        </button>
        <button
          type="button"
          className={`btn btn-decline ${decidedNow === "declined" ? "is-pressed" : ""}`}
          aria-pressed={decidedNow === "declined"}
          disabled={!latest || recorded !== "declined"}
          onClick={() => onSeek(recordedIdx)}
          title="Replay mode: jumps to the recorded decision"
        >
          Decline
        </button>
        <span className="muted small replay-note">
          {latest
            ? decidedNow
              ? `Recorded: ${decidedNow} by user`
              : recorded
                ? `Replay: the recorded answer is "${recorded}"`
                : "No decision recorded"
            : "Replay mode: decisions are recorded"}
        </span>
      </div>
    </div>
  );
}

function VerifierCards({ state, onSelect }: { state: ViewState; onSelect: Select }) {
  return (
    <div className="card verifiers-card">
      <div className="card-head">
        <h2 className="card-title">Verifiers</h2>
        <span className="muted small">
          {state.verifiers.filter((v) => v.status === "pass").length}/{state.verifiers.length} pass
        </span>
      </div>
      <ul className="verifier-list">
        {state.verifiers.map((v) => (
          <li key={v.id} className={`verifier status-${v.status}`}>
            <div className="verifier-head">
              <button type="button" className="link-btn verifier-name" onClick={() => onSelect({ type: "node", id: v.id })}>
                {v.label}
              </button>
              <StatusChip status={v.status} />
            </div>
            <div className="verifier-body small">
              <span className="verifier-what">{v.checking ?? "Not started"}</span>
              <span className="verifier-meta">
                {v.evidence ? (
                  <a
                    className="evidence mono"
                    href={`#evidence-${v.id}`}
                    onClick={(ev) => {
                      ev.preventDefault();
                      if (v.eventId) onSelect({ type: "event", id: v.eventId });
                    }}
                    title={`${v.evidence} (mock evidence link)`}
                  >
                    evidence ↗
                  </a>
                ) : (
                  <span className="muted">no evidence yet</span>
                )}
                {v.t !== undefined && <span className="mono muted">t+{fmtTime(v.t)}</span>}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ApprovalInbox({
  state,
  label,
  events,
  onSeek,
}: {
  state: ViewState;
  label: (id?: string) => string;
  events: ReplayEvent[];
  onSeek: (i: number) => void;
}) {
  return (
    <div className="card inbox-card">
      <div className="card-head">
        <h2 className="card-title">Approval inbox</h2>
        <span className="muted small">{state.approvals.length} request{state.approvals.length === 1 ? "" : "s"}</span>
      </div>
      {state.approvals.length === 0 ? (
        <p className="muted">Approval requests from the Control Room appear here.</p>
      ) : (
        <ul className="inbox-list">
          {[...state.approvals].reverse().map((a) => (
            <li key={a.approvalId} className={`approval ${a.decision ? `is-${a.decision}` : "is-pending"}`}>
              <button
                type="button"
                className="approval-btn"
                onClick={() => onSeek(events.findIndex((e) => e.id === (a.answerEventId ?? a.requestEventId)))}
              >
                <span className="approval-head">
                  <span className="mono">{a.approvalId}</span>
                  <StatusChip status={a.decision === "approved" ? "ok" : a.decision === "declined" ? "declined" : "waiting"} />
                </span>
                <span className="approval-action">{a.action}</span>
                <span className="approval-meta small">
                  asked by {label(a.requestedBy)} · on {label(a.target)}
                </span>
                <span className="approval-meta small">
                  {a.decision ? `answer: ${a.decision} by ${label(a.by)}` : "answer: pending…"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
