import type { ReactNode } from "react";
import type { ReplayEvent } from "../types/events";
import type { ViewState } from "../state/derive";
import { ChevronIcon, ResourceIcon } from "./Icons";
import { ModeChip, StatusChip } from "./Chips";

interface Props {
  state: ViewState;
  events: ReplayEvent[];
  open: boolean;
  onToggle: () => void;
  onSelect: (s: { type: "node" | "event"; id: string }) => void;
}

type StepStatus = "pending" | "active" | "done" | "failed";

export function ThinkingPanel({ state, open, onToggle, onSelect }: Props) {
  const th = state.thinking;
  const s = th.steps;
  const thinking = state.mode === "THINKING";
  const lastDone = th.progress; // number of completed pipeline steps
  const order = ["read", "analyze", "inspect", "dissect"] as const;
  const status = (i: number): StepStatus => {
    if (i < 4 && s[order[i]]?.failed) return "failed";
    if (state.thinkingFailed) return i < lastDone ? "done" : "pending";
    return i < lastDone ? "done" : i === lastDone && thinking && state.current ? "active" : "pending";
  };
  const latest = th.restatements[th.restatements.length - 1];

  return (
    <section className={`thinking-panel ${thinking ? "is-prominent" : "is-history"} ${open ? "is-open" : "is-closed"}`} aria-label="Thinking State">
      <div className="thinking-head">
        <button type="button" className="thinking-toggle" aria-expanded={open} onClick={onToggle}>
          <ChevronIcon open={open} />
          <span className="thinking-title">Thinking State</span>
          <span className="muted small">Governing brain · read-only</span>
        </button>
        <div className="thinking-progress" aria-label={`Thinking progress ${lastDone} of 6`}>
          <span className="progress-track">
            <span className="progress-fill" style={{ width: `${(lastDone / 6) * 100}%` }} />
          </span>
          <span className="mono small">{lastDone}/6</span>
        </div>
        {!thinking && <ModeChip mode={state.mode} small />}
        {!thinking && <span className="muted small">kept in history</span>}
      </div>

      {state.brainSays.length > 0 && (
        <div className="brain-output" role="status">
          <span className="brain-output-label small">Brain output (Governing brain)</span>
          {state.brainSays.map((b) => (
            <q key={b.eventId} className="brain-output-text">
              {b.text}
            </q>
          ))}
          {state.thinkingFailed && <span className="small muted">The record could not be read. Mode stays THINKING; nothing crosses the Gate.</span>}
        </div>
      )}
      {open && (
        <ol className="thinking-steps">
          <Step n={1} name="Read" status={status(0)} onOpen={s.read && (() => onSelect({ type: "event", id: s.read!.eventId }))}>
            {s.read ? (
              <>
                <ul className="plain-list">
                  {s.read.items?.map((x) => <li key={x}>{x}</li>)}
                </ul>
                {s.read.failed && <p className="small tone-fail-text">Read failed: the record is unreadable.</p>}
              </>
            ) : (
              <Empty>The query and the record entries it touches.</Empty>
            )}
          </Step>

          <Step n={2} name="Analyze" status={status(1)} onOpen={s.analyze && (() => onSelect({ type: "event", id: s.analyze!.eventId }))}>
            {s.analyze ? (
              <div className="two-col">
                <div>
                  <div className="col-head tone-ok-text">In record</div>
                  <ul className="plain-list">
                    {s.analyze.inRecord?.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                </div>
                <div>
                  <div className="col-head tone-wait-text">Not in record</div>
                  <ul className="plain-list">
                    {s.analyze.notInRecord?.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                </div>
              </div>
            ) : (
              <Empty>What is known, and what is missing.</Empty>
            )}
          </Step>

          <Step n={3} name="Inspect" status={status(2)} onOpen={s.inspect && (() => onSelect({ type: "event", id: s.inspect!.eventId }))}>
            {s.inspect ? (
              <ul className="icon-list">
                {s.inspect.items?.map((x) => (
                  <li key={x}>
                    <ResourceIcon text={x} />
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Resources consulted, read-only.</Empty>
            )}
          </Step>

          <Step n={4} name="Dissect" status={status(3)} onOpen={s.dissect && (() => onSelect({ type: "event", id: s.dissect!.eventId }))}>
            {s.dissect ? (
              <ul className="part-chips">
                {s.dissect.parts?.map((p) => (
                  <li key={p.text} className={`part-chip ${p.known ? "is-known" : "is-unknown"}`}>
                    <span className="part-flag">{p.known ? "known" : "unknown"}</span> {p.text}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>The query split into parts.</Empty>
            )}
          </Step>

          <Step
            n={5}
            name="Options"
            status={status(4)}
            wide
            onOpen={th.optionsEventId ? () => onSelect({ type: "event", id: th.optionsEventId! }) : undefined}
          >
            {th.options ? (
              <ul className="option-cards">
                {th.options.map((o, i) => (
                  <li key={o.id} className={`option-card ${o.id === th.selectedOptionId ? "is-selected" : ""}`}>
                    <div className="option-head">
                      <span className="opt-letter mono">{String.fromCharCode(65 + i)}</span>
                      <span className="option-title">{o.title}</span>
                    </div>
                    <p className="option-reason">{o.reasoning}</p>
                    <div className="option-sources small">
                      <span className="muted">Sources:</span> {o.sources.join(" · ")}
                    </div>
                    <div className="option-tags">
                      {o.id === th.selectedOptionId && <span className="tag tag-selected">✓ selected</span>}
                      {o.id === th.recommendedOptionId && <span className="tag">recommended</span>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Exactly three options.</Empty>
            )}
          </Step>

          <Step n={6} name="Restatement" status={status(5)} onOpen={latest && (() => onSelect({ type: "event", id: latest.eventId }))}>
            {latest ? (
              <div className="restatement-history">
                {[...th.restatements].reverse().map((r, i) => (
                  <div key={r.restatementId} className={`restatement-item ${i === 0 ? "is-latest" : "is-old"}`}>
                    <div className="restatement-head">
                      <span className="mono">
                        {r.restatementId} · rev {r.revision}
                      </span>
                      {r.decision && <StatusChip status={r.decision === "approved" ? "ok" : "declined"} />}
                    </div>
                    <p className={i === 0 ? "restatement-text" : "small muted"}>{r.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>The selected option as one clear statement.</Empty>
            )}
          </Step>
        </ol>
      )}
    </section>
  );
}

function Step(props: { n: number; name: string; status: StepStatus; children: ReactNode; wide?: boolean; onOpen?: (() => void) | false | undefined }) {
  return (
    <li className={`t-step is-${props.status} ${props.wide ? "is-wide" : ""}`}>
      <div className="t-step-head">
        <span className="t-step-num mono">{props.n}</span>
        <span className="t-step-name">{props.name}</span>
        <span className={`t-step-status small is-${props.status}`}>{props.status}</span>
        {props.onOpen && (
          <button type="button" className="link-btn small" onClick={props.onOpen}>
            event
          </button>
        )}
      </div>
      <div className="t-step-body">{props.children}</div>
    </li>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="muted small">{children}</p>;
}
