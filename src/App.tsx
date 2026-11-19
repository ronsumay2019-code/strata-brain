import { useCallback, useEffect, useMemo, useState } from "react";
import directionsJson from "./data/directions.json";
import { createEventSource } from "./source";
import { deriveState } from "./state/derive";
import { useEventLog } from "./state/useEventLog";
import { usePlayer } from "./state/usePlayer";
import { ControlRoom } from "./components/ControlRoom";
import { DetailDrawer, type Selection } from "./components/DetailDrawer";
import { Gate } from "./components/Gate";
import { Header, type DirectionMeta } from "./components/Header";
import { TalkTrack } from "./components/TalkTrack";
import { ThinkingPanel } from "./components/ThinkingPanel";
import { Timeline } from "./components/Timeline";
import { prefersReducedMotion } from "./components/useSize";

const directions = directionsJson as DirectionMeta[];
const params = new URLSearchParams(window.location.search);

function initialDirection(): number {
  const fromUrl = Number(params.get("dir"));
  if ([1, 2, 3].includes(fromUrl)) return fromUrl;
  try {
    const saved = Number(window.localStorage.getItem("viz.direction"));
    if ([1, 2, 3].includes(saved)) return saved;
  } catch {
    /* storage unavailable: fall back to default */
  }
  return 1;
}

export function App() {
  const source = useMemo(() => createEventSource(), []);
  const { nodes, events, error } = useEventLog(source);
  const [direction, setDirection] = useState(initialDirection);
  const [selection, setSelection] = useState<Selection>(null);
  const [thinkingToggle, setThinkingToggle] = useState<boolean | null>(null);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const player = usePlayer(events, source.live);

  // optional deep link: ?at=e018 starts the replay at that event
  useEffect(() => {
    const at = params.get("at");
    if (!at || !events.length) return;
    const i = events.findIndex((e) => e.id === at);
    if (i >= 0) player.seek(i);
    // only on first load of the log (deliberately not re-run when the cursor changes)
  }, [events.length > 0]);

  useEffect(() => {
    try {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const on = () => setReducedMotion(mq.matches);
      mq.addEventListener("change", on);
      return () => mq.removeEventListener("change", on);
    } catch {
      return undefined;
    }
  }, []);

  const chooseDirection = useCallback((id: number) => {
    setDirection(id);
    try {
      window.localStorage.setItem("viz.direction", String(id));
    } catch {
      /* ignore */
    }
    const url = new URL(window.location.href);
    url.searchParams.set("dir", String(id));
    window.history.replaceState(null, "", url);
  }, []);

  const state = useMemo(() => deriveState(nodes, events, player.cursor), [nodes, events, player.cursor]);

  // Thinking panel: open while THINKING, collapsed afterwards unless the user toggles it.
  useEffect(() => setThinkingToggle(null), [state.mode]);
  const thinkingOpen = thinkingToggle ?? state.mode === "THINKING";

  // keyboard: space = play/pause, left/right = step, Esc = close drawer
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el?.isContentEditable) return;
      if (ev.key === "Escape") setSelection(null);
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key === " " && tag !== "BUTTON") {
        ev.preventDefault();
        player.toggle();
      } else if (ev.key === "ArrowRight") {
        ev.preventDefault();
        player.step(1);
      } else if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        player.step(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player]);

  const select = useCallback((s: { type: "node" | "event"; id: string }) => setSelection(s), []);
  const dir = directions.find((d) => d.id === direction) ?? directions[0];

  if (error) return <div className="app-error">Could not load events: {error}</div>;

  return (
    <div
      className={`app dir-${direction} mode-${state.mode.toLowerCase()} ${state.handoffStage ? `handoff-${state.handoffStage}` : ""} ${selection ? "has-drawer" : ""}`}
    >
      <a className="skip-link" href="#control-room">
        Skip to Control Room
      </a>
      <div className="top-sticky">
        <Header
          mode={state.mode}
          modeKey={`${state.mode}`}
          directions={directions}
          direction={direction}
          onDirection={chooseDirection}
          sourceLabel={source.label}
        />
        <Gate state={state} nodes={nodes} events={events} onSeek={player.seek} onSelect={select} />
      </div>

      <main className="main">
        <div className="area-thinking">
          <ThinkingPanel
            state={state}
            events={events}
            open={thinkingOpen}
            onToggle={() => setThinkingToggle(!thinkingOpen)}
            onSelect={select}
          />
        </div>
        <div className="area-room" id="control-room">
          <ControlRoom
            direction={direction}
            nodes={nodes}
            state={state}
            events={events}
            reducedMotion={reducedMotion}
            selectedId={selection?.type === "node" ? selection.id : undefined}
            onSelect={select}
            onSeek={player.seek}
          />
          <Timeline
            events={events}
            cursor={player.cursor}
            playing={player.playing}
            speed={player.speed}
            onToggle={player.toggle}
            onStep={player.step}
            onSeek={player.seek}
            onSpeed={player.setSpeed}
            onSelectEvent={(id) => select({ type: "event", id })}
          />
        </div>
        <div className="area-talk">
          <TalkTrack events={events} cursor={player.cursor} onSeek={player.seek} reducedMotion={reducedMotion} />
        </div>
      </main>

      <footer className="app-footer">
        <div>
          <strong>
            Direction {dir.id}: {dir.name}
          </strong>{" "}
          <span className="muted">· {dir.tagline}</span>
        </div>
        <p className="small muted footer-rationale">{dir.rationale}</p>
        <p className="small muted">
          Keyboard: <kbd>space</kbd> play/pause · <kbd>←</kbd>/<kbd>→</kbd> step · <kbd>Esc</kbd> close details. Mock data only; no
          real credentials, URLs or people.
        </p>
      </footer>

      <DetailDrawer
        selection={selection}
        nodes={nodes}
        events={events}
        state={state}
        onClose={() => setSelection(null)}
        onSelect={select}
        onSeek={player.seek}
      />
    </div>
  );
}
