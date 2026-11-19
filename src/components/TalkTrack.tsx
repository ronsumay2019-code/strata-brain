import { useEffect, useRef, useState } from "react";
import { CHAPTERS, type Chapter, type Mode, type ReplayEvent } from "../types/events";
import { fmtTime } from "../state/derive";
import { ModeChip } from "./Chips";
import { CopyIcon } from "./Icons";

interface Props {
  events: ReplayEvent[];
  cursor: number;
  onSeek: (i: number) => void;
  reducedMotion: boolean;
}

function chapterModes(events: ReplayEvent[], c: Chapter): Mode[] {
  const out: Mode[] = [];
  for (const e of events) if (e.chapter === c && !out.includes(e.mode)) out.push(e.mode);
  return out;
}

/** Plain-language talk track. Narration comes only from each event's `narrative` field. */
export function buildTalkTrackText(events: ReplayEvent[]): string {
  const lines: string[] = ["Talk track", ""];
  for (const c of CHAPTERS) {
    const evs = events.filter((e) => e.chapter === c);
    if (!evs.length) continue;
    lines.push(`${c} (${chapterModes(events, c).join(" → ")})`);
    for (const e of evs) lines.push(`  [${fmtTime(e.t)}] ${e.narrative}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function TalkTrack({ events, cursor, onSeek, reducedMotion }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");

  useEffect(() => {
    const list = listRef.current;
    const line = list?.querySelector<HTMLElement>(`[data-index="${cursor}"]`);
    if (!list || !line) return;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
    // Center the current line inside its scroll container(s) without scrolling the page.
    // In some directions each chapter column scrolls on its own (board layout).
    const chapter = line.closest<HTMLElement>(".talk-chapter");
    const vBox = chapter && chapter.scrollHeight > chapter.clientHeight + 1 ? chapter : list;
    const lr = line.getBoundingClientRect();
    const vr = vBox.getBoundingClientRect();
    vBox.scrollTo({ top: Math.max(0, vBox.scrollTop + lr.top - vr.top - vBox.clientHeight / 2 + lr.height / 2), behavior });
    if (list.scrollWidth > list.clientWidth + 1) {
      const br = list.getBoundingClientRect();
      list.scrollTo({ left: Math.max(0, list.scrollLeft + lr.left - br.left - list.clientWidth / 2 + lr.width / 2), behavior });
    }
  }, [cursor, reducedMotion]);

  const copy = async () => {
    const text = buildTalkTrackText(events);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      // fallback for browsers without clipboard permission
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

  return (
    <section className="talk" aria-label="Talk track">
      <div className="talk-head">
        <h2 className="card-title">Talk track</h2>
        <span className="muted small">plain-language narration · click a line to jump</span>
        <button type="button" className="btn btn-ghost small" onClick={copy}>
          <CopyIcon /> {copied === "ok" ? "Copied" : copied === "fail" ? "Copy failed" : "Copy as text"}
        </button>
      </div>
      <div className="talk-list" ref={listRef}>
        {CHAPTERS.map((c) => {
          const evs = events.map((e, i) => ({ e, i })).filter((x) => x.e.chapter === c);
          if (!evs.length) return null;
          const active = evs.some((x) => x.i === cursor);
          return (
            <div key={c} className={`talk-chapter ${active ? "is-active" : ""}`}>
              <h3 className="talk-chapter-head">
                <span className="talk-chapter-name">{c}</span>
                <span className="talk-chapter-modes">
                  {chapterModes(events, c).map((m) => (
                    <ModeChip key={m} mode={m} small />
                  ))}
                </span>
              </h3>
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
        })}
      </div>
    </section>
  );
}
