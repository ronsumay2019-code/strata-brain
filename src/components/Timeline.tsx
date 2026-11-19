import { useRef } from "react";
import { CHAPTERS, type ReplayEvent } from "../types/events";
import { edgeKind, fmtTime } from "../state/derive";
import { SPEEDS, type Speed } from "../state/usePlayer";
import { PauseIcon, PlayIcon, StepBackIcon, StepFwdIcon } from "./Icons";
import { useSize } from "./useSize";

interface Props {
  events: ReplayEvent[];
  cursor: number;
  playing: boolean;
  speed: Speed;
  onToggle: () => void;
  onStep: (d: number) => void;
  onSeek: (i: number) => void;
  onSpeed: (s: Speed) => void;
  onSelectEvent: (id: string) => void;
}

export function Timeline({ events, cursor, playing, speed, onToggle, onStep, onSeek, onSpeed, onSelectEvent }: Props) {
  const [ref, size] = useSize<HTMLDivElement>();
  const dragging = useRef(false);
  const W = size.width;
  const pad = 8;
  const tMax = events.length ? events[events.length - 1].t : 1;
  const x = (t: number) => pad + (t / (tMax || 1)) * (W - 2 * pad);
  const cur = events[cursor];

  const nearest = (clientX: number) => {
    const el = ref.current;
    if (!el || !events.length) return 0;
    const rx = clientX - el.getBoundingClientRect().left;
    let best = 0;
    let bestD = Infinity;
    events.forEach((e, i) => {
      const d = Math.abs(x(e.t) - rx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };

  // mode bands: contiguous runs of the same mode
  const bands: { mode: string; x1: number; x2: number }[] = [];
  events.forEach((e, i) => {
    const x1 = x(e.t);
    const x2 = i + 1 < events.length ? x(events[i + 1].t) : W - pad;
    const last = bands[bands.length - 1];
    if (last && last.mode === e.mode) last.x2 = x2;
    else bands.push({ mode: e.mode, x1, x2 });
  });
  const chapterStarts = CHAPTERS.map((c) => {
    const i = events.findIndex((e) => e.chapter === c);
    return i < 0 ? null : { chapter: c, x: x(events[i].t), i };
  }).filter(Boolean) as { chapter: string; x: number; i: number }[];

  return (
    <section className="timeline" aria-label="Event timeline">
      <div className="timeline-controls">
        <button type="button" className="icon-btn" onClick={() => onStep(-1)} aria-label="Step back (left arrow)" title="Step back (←)">
          <StepBackIcon />
        </button>
        <button type="button" className="icon-btn play-btn" onClick={onToggle} aria-label={playing ? "Pause (space)" : "Play (space)"} title="Play / pause (space)">
          {playing ? <PauseIcon /> : <PlayIcon />}
          <span>{playing ? "Pause" : "Play"}</span>
        </button>
        <button type="button" className="icon-btn" onClick={() => onStep(1)} aria-label="Step forward (right arrow)" title="Step forward (→)">
          <StepFwdIcon />
        </button>
        <div className="speed" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" className={`speed-btn ${s === speed ? "is-on" : ""}`} aria-pressed={s === speed} onClick={() => onSpeed(s)}>
              {s}x
            </button>
          ))}
        </div>
        <label className="jump">
          <span className="small muted">Jump to</span>
          <select value={cursor} onChange={(e) => onSeek(Number(e.target.value))}>
            {events.map((e, i) => (
              <option key={e.id} value={i}>
                {e.id} · {e.type} · {e.chapter}
              </option>
            ))}
          </select>
        </label>
        <span className="timeline-pos mono small">
          {cur ? `${cur.id} · ${cursor + 1}/${events.length} · t+${fmtTime(cur.t)}` : "no events"}
        </span>
        {cur && (
          <button type="button" className="link-btn small" onClick={() => onSelectEvent(cur.id)}>
            event details
          </button>
        )}
      </div>

      <div
        className="timeline-track"
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label="Replay position"
        aria-valuemin={1}
        aria-valuemax={events.length}
        aria-valuenow={cursor + 1}
        aria-valuetext={cur ? `${cur.id}: ${cur.narrative}` : undefined}
        onKeyDown={(ev) => {
          if (ev.key === "Home") onSeek(0);
          if (ev.key === "End") onSeek(events.length - 1);
        }}
        onPointerDown={(ev) => {
          dragging.current = true;
          (ev.target as Element).setPointerCapture?.(ev.pointerId);
          onSeek(nearest(ev.clientX));
        }}
        onPointerMove={(ev) => dragging.current && onSeek(nearest(ev.clientX))}
        onPointerUp={() => (dragging.current = false)}
      >
        {W > 0 && (
          <svg width={W} height={58} aria-hidden="true">
            {bands.map((b, i) => (
              <g key={i}>
                <rect x={b.x1} y={16} width={Math.max(0, b.x2 - b.x1)} height={30} className={`band mode-band-${b.mode.toLowerCase()}`} />
                {b.x2 - b.x1 > 54 && (
                  <text x={b.x1 + 4} y={42} className="band-label">
                    {b.mode}
                  </text>
                )}
              </g>
            ))}
            {chapterStarts.map((c, i) => {
              const next = chapterStarts[i + 1]?.x ?? W - pad;
              return (
                <g key={c.chapter}>
                  <line x1={c.x} x2={c.x} y1={2} y2={46} className="chapter-mark" />
                  {next - c.x > 44 && (
                    <text x={c.x + 3} y={11} className="chapter-label">
                      {c.chapter}
                    </text>
                  )}
                </g>
              );
            })}
            {events.map((e, i) => (
              <rect
                key={e.id}
                x={x(e.t) - 1.5}
                y={18}
                width={3}
                height={i === cursor ? 26 : 16}
                className={`tick edge-${edgeKind(e)} ${i <= cursor ? "is-past" : "is-future"}`}
              />
            ))}
            {cur && (
              <g className="playhead">
                <line x1={x(cur.t)} x2={x(cur.t)} y1={12} y2={52} />
                <circle cx={x(cur.t)} cy={52} r={4} />
              </g>
            )}
          </svg>
        )}
      </div>
    </section>
  );
}
