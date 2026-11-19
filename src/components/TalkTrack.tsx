import { useEffect, useMemo, useRef, useState } from "react";
import { CHAPTERS, type Chapter, type Mode, type Node, type ReplayEvent } from "../types/events";
import { fmtTime } from "../state/derive";
import { computeGate, type GateKey } from "../state/gate";
import { ModeChip } from "./Chips";
import { CopyIcon } from "./Icons";

interface Props {
  events: ReplayEvent[];
  nodes: Node[];
  cursor: number;
  onSeek: (i: number) => void;
  reducedMotion: boolean;
  /** Mission Board: talk-track cards grouped as Gate steps. */
  groupByGate?: boolean;
}

/** Gate steps used to group talk-track cards in the Mission Board (by chapter). */
const GATE_STEPS: { title: string; keys: (GateKey | "release")[]; chapters: Chapter[] }[] = [
  { title: "Restate", keys: ["restate"], chapters: ["Query", "Thinking", "Options"] },
  { title: "Human Approved", keys: ["approved"], chapters: ["Acceptance"] },
  { title: "Command Ran", keys: ["command"], chapters: ["Build", "Approvals"] },
  { title: "Test 10/10 · PR/Commit", keys: ["tests", "commit"], chapters: ["Testing"] },
  { title: "Document Exists NOW · verifiers", keys: ["document", "tests"], chapters: ["Verification"] },
  { title: "Release (6/6)", keys: ["release"], chapters: ["Release"] },
];

function chapterModes(events: ReplayEvent[], c: Chapter): Mode[] {
  const out: Mode[] = [];
  for (const e of events) if (e.chapter === c && !out.includes(e.mode)) out.push(e.mode);
  return out;
}

/** Plain-language talk track. Narration comes only from each event's `narrative` field. */
export function buildTalkTrackText(events: ReplayEvent[]): string {
  const lines: string[] = ["Talk track (mock replay, not a real run)", ""];
  for (const c of CHAPTERS) {
    const evs = events.filter((e) => e.chapter === c);
    if (!evs.length) continue;
    lines.push(`${c} (${chapterModes(events, c).join(" → ")})`);
    for (const e of evs) lines.push(`  [${fmtTime(e.t)}] ${e.narrative}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function TalkTrack({ events, nodes, cursor, onSeek, reducedMotion, groupByGate }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const gate = useMemo(() => computeGate(nodes, events, cursor), [nodes, events, cursor]);

  useEffect(() => {
    const list = listRef.current;
    const line = list?.querySelector<HTMLElement>(`[data-index="${cursor}"]`);
    if (!list || !line) return;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
    // Center the current line inside its scroll container(s) without scrolling the page.
    const column = line.closest<HTMLElement>(".talk-chapter");
    const vBox = column && column.scrollHeight > column.clientHeight + 1 ? column : list;
    const lr = line.getBoundingClientRect();
    const vr = vBox.getBoundingClientRect();
    vBox.scrollTo({ top: Math.max(0, vBox.scrollTop + lr.top - vr.top - vBox.clientHeight / 2 + lr.height / 2), behavior });
    if (list.scrollWidth > list.clientWidth + 1) {
      const br = list.getBoundingClientRect();
      list.scrollTo({ left: Math.max(0, list.scrollLeft + lr.left - br.left - list.clientWidth / 2 + lr.width / 2), behavior });
    }
  }, [cursor, reducedMotion, groupByGate]);

  const copy = async () => {
    const text = buildTalkTrackText(events);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        setCopied(ok ? "ok" : "fail");
      } catch {
        setCopied("fail");
      }
    }
    window.setTimeout(() => setCopied("idle"), 2000);
  };

  const indexed = events.map((e, i) => ({ e, i }));
  const renderChapter = (c: Chapter, sub: boolean) => {
    const evs = indexed.filter((x) => x.e.chapter === c);
    if (!evs.length) return null;
    const Head = sub ? "h4" : "h3";
    return (
      <div key={c} className={sub ? "talk-sub" : `talk-chapter ${evs.some((x) => x.i === cursor) ? "is-active" : ""}`}>
        <Head className="talk-chapter-head">
          <span className="talk-chapter-name">{c}</span>
          <span className="talk-chapter-modes">
            {chapterModes(events, c).map((m) => (
              <ModeChip key={m} mode={m} small />
            ))}
          </span>
        </Head>
        <ol className="talk-lines">
          {evs.map(({ e, i }) => (
            <li key={e.id}>
              <button
                type="button"
                data-index={i}
                className={`talk-line ${i === cursor ? "is-current" : i < cursor ? "is-past" : "is-future"}`}
                aria-current={i === cursor ? "true" : undefined}
                onClick={() => onSeek(i)}
              >
                <span className="talk-t mono">{fmtTime(e.t)}</span>
                <span className="talk-text">{e.narrative}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    );
  };

  return (
    <section className={`talk ${groupByGate ? "talk-gate-board" : ""}`} aria-label="Talk track">
      <div className="talk-head">
        <h2 className="card-title">Talk track</h2>
        <span className="muted small">
          plain-language narration · mock replay · {groupByGate ? "cards grouped as Gate steps" : "click a line to jump"}
        </span>
        <button type="button" className="btn btn-ghost small" onClick={copy}>
          <CopyIcon /> {copied === "ok" ? "Copied" : copied === "fail" ? "Copy failed" : "Copy as text"}
        </button>
      </div>
      <div className="talk-list" ref={listRef}>
        {groupByGate
          ? GATE_STEPS.map((step, n) => {
              const has = indexed.some((x) => step.chapters.includes(x.e.chapter));
              if (!has) return null;
              const met = step.keys.every((k) => (k === "release" ? gate.releaseOpen : gate.categories.find((c) => c.key === k)?.met));
              const active = indexed.some((x) => x.i === cursor && step.chapters.includes(x.e.chapter));
              return (
                <div key={step.title} className={`talk-chapter gate-step ${active ? "is-active" : ""} ${met ? "is-met" : ""}`}>
                  <h3 className="gate-step-head">
                    <span className="gate-step-num mono">Gate step {n + 1}</span>
                    <span className="gate-step-title">{step.title}</span>
                    <span className={`chip chip-sm ${met ? "tone-ok" : ""}`}>{met ? "met" : "not met"}</span>
                  </h3>
                  {step.chapters.map((c) => renderChapter(c, true))}
                </div>
              );
            })
          : CHAPTERS.map((c) => renderChapter(c, false))}
      </div>
    </section>
  );
}
