import { useEffect, useRef } from "react";
import type { Node, ReplayEvent } from "../types/events";
import { edgeKind, EDGE_KIND_LABEL, fmtTime, relatedEvents, type ViewState } from "../state/derive";
import { BrainModeChip, ModeChip, StatusChip, VaultChip } from "./Chips";
import { CloseIcon } from "./Icons";

export type Selection = { type: "node" | "event"; id: string } | null;

interface Props {
  selection: Selection;
  nodes: Node[];
  events: ReplayEvent[];
  state: ViewState;
  onClose: () => void;
  onSelect: (s: { type: "node" | "event"; id: string }) => void;
  onSeek: (i: number) => void;
}

const INPUT_KEYS = ["text", "input", "action", "endpoint", "method", "attempt", "checking", "step", "items", "approvalId", "target", "requestedBy", "optionId", "restatementId", "stage", "to", "from", "queryId", "submittedBy", "tool", "connector", "verifierId", "revision"];
const OUTPUT_KEYS = ["output", "result", "code", "evidence", "decision", "by", "summary", "message", "recoverable", "inRecord", "notInRecord", "parts", "options"];

export function DetailDrawer({ selection, nodes, events, state, onClose, onSelect, onSeek }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selection) closeRef.current?.focus();
  }, [selection]);
  if (!selection) return null;
  const label = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;
  const idxOf = (id: string) => events.findIndex((e) => e.id === id);

  let body: JSX.Element | null = null;
  let title = "";
  if (selection.type === "node") {
    const n = nodes.find((x) => x.id === selection.id);
    if (n) {
      title = n.label;
      const involved = events.map((e, i) => ({ e, i })).filter(({ e }) => e.from === n.id || e.to === n.id);
      const seen = involved.filter(({ i }) => i <= state.cursor);
      body = (
        <>
          <dl className="dl">
            <dt>id</dt>
            <dd className="mono">{n.id}</dd>
            <dt>kind</dt>
            <dd>{n.kind}</dd>
            <dt>layer</dt>
            <dd>{n.layer === "gate" ? "Outside Gate" : "Control Room"}</dd>
            {n.stage && (
              <>
                <dt>stage</dt>
                <dd>{n.stage === "A" ? "A · build-test" : "B · live"}</dd>
              </>
            )}
            {n.model && (
              <>
                <dt>model</dt>
                <dd className="mono">{n.model}</dd>
              </>
            )}
            {state.chips[n.id] && (
              <>
                <dt>mode chip</dt>
                <dd>
                  <BrainModeChip chip={state.chips[n.id]} />
                </dd>
              </>
            )}
            {n.credential && (
              <>
                <dt>credential</dt>
                <dd>
                  <VaultChip /> <span className="small muted">held in the vault; no value is stored or shown here</span>
                </dd>
              </>
            )}
            <dt>timing</dt>
            <dd className="mono">
              {seen.length
                ? `first t+${fmtTime(seen[0].e.t)} · last t+${fmtTime(seen[seen.length - 1].e.t)} · ${seen.length} event(s) so far`
                : "not involved yet"}
            </dd>
          </dl>
          <h3 className="drawer-sub">Events involving this node ({involved.length})</h3>
          <EventList items={involved} cursor={state.cursor} label={label} onSelect={onSelect} />
        </>
      );
    }
  } else {
    const i = idxOf(selection.id);
    const e = events[i];
    if (e) {
      title = `${e.id} · ${e.type}`;
      const p = (e.payload ?? {}) as Record<string, unknown>;
      const inputs = Object.entries(p).filter(([k]) => INPUT_KEYS.includes(k) && !OUTPUT_KEYS.includes(k));
      const outputs = Object.entries(p).filter(([k]) => OUTPUT_KEYS.includes(k));
      const next = events[i + 1];
      const rel = relatedEvents(e, events).map((x) => ({ e: x, i: idxOf(x.id) }));
      body = (
        <>
          <p className="drawer-narrative">{e.narrative}</p>
          <dl className="dl">
            <dt>from → to</dt>
            <dd>
              <button type="button" className="link-btn" onClick={() => onSelect({ type: "node", id: e.from })}>
                {label(e.from)}
              </button>{" "}
              →{" "}
              <button type="button" className="link-btn" onClick={() => onSelect({ type: "node", id: e.to })}>
                {label(e.to)}
              </button>
            </dd>
            <dt>chapter</dt>
            <dd>{e.chapter}</dd>
            <dt>mode after</dt>
            <dd>
              <ModeChip mode={e.mode} small />
            </dd>
            <dt>status</dt>
            <dd>
              <StatusChip status={e.status} />
            </dd>
            <dt>edge</dt>
            <dd>{EDGE_KIND_LABEL[edgeKind(e)]}</dd>
            <dt>timing</dt>
            <dd className="mono">
              t+{fmtTime(e.t)} ({e.t} ms){next ? ` · next event after ${next.t - e.t} ms` : " · last event"}
            </dd>
            <dt>summary</dt>
            <dd className="mono small">{e.summary}</dd>
          </dl>
          <h3 className="drawer-sub">Inputs (mock)</h3>
          <KV entries={inputs} />
          <h3 className="drawer-sub">Outputs (mock)</h3>
          <KV entries={outputs} />
          <button type="button" className="btn btn-ghost small" onClick={() => onSeek(i)}>
            Jump replay to this event
          </button>
          <h3 className="drawer-sub">Related events ({rel.length})</h3>
          <EventList items={rel} cursor={state.cursor} label={label} onSelect={onSelect} />
        </>
      );
    }
  }

  return (
    <aside className="drawer" role="dialog" aria-modal="false" aria-label={`Details: ${title}`}>
      <div className="drawer-head">
        <span className="drawer-kind small muted">{selection.type === "node" ? "Node" : "Event"}</span>
        <h2 className="drawer-title">{title || selection.id}</h2>
        <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close details (Escape)">
          <CloseIcon />
        </button>
      </div>
      <div className="drawer-body">{body ?? <p className="muted">Not found.</p>}</div>
    </aside>
  );
}

function KV({ entries }: { entries: [string, unknown][] }) {
  if (!entries.length) return <p className="muted small">none</p>;
  return (
    <dl className="dl dl-kv">
      {entries.map(([k, v]) => (
        <div key={k} className="kv-row">
          <dt className="mono">{k}</dt>
          <dd className="mono small">{typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : <pre>{JSON.stringify(v, null, 2)}</pre>}</dd>
        </div>
      ))}
    </dl>
  );
}

function EventList({
  items,
  cursor,
  label,
  onSelect,
}: {
  items: { e: ReplayEvent; i: number }[];
  cursor: number;
  label: (id: string) => string;
  onSelect: (s: { type: "event"; id: string }) => void;
}) {
  if (!items.length) return <p className="muted small">none</p>;
  return (
    <ul className="drawer-events">
      {items.map(({ e, i }) => (
        <li key={e.id} className={i > cursor ? "is-future" : ""}>
          <button type="button" className="link-btn drawer-event" onClick={() => onSelect({ type: "event", id: e.id })}>
            <span className="mono">{e.id}</span> <span className="mono small">{e.type}</span>{" "}
            <span className="small">
              {label(e.from)} → {label(e.to)}
            </span>
            {i > cursor && <span className="upcoming">upcoming</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
