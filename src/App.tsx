import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import directionsJson from "./data/directions.json";
import { SCENARIOS, createEventSource, isDemoScenario, isScenarioKey, type ScenarioKey } from "./source";
import { deriveState } from "./state/derive";
import { useEventLog } from "./state/useEventLog";
import { usePlayer } from "./state/usePlayer";
import { ControlRoom } from "./components/ControlRoom";
import { DetailDrawer, type Selection } from "./components/DetailDrawer";
import { Gate } from "./components/Gate";
import { GateBar } from "./components/GateBar";
import { Header, type DirectionMeta } from "./components/Header";
import { PresetCards } from "./components/PresetCards";
import { TalkTrack } from "./components/TalkTrack";
import { ThinkingPanel } from "./components/ThinkingPanel";
import { Timeline } from "./components/Timeline";
import { prefersReducedMotion } from "./components/useSize";

const directions = directionsJson as DirectionMeta[];
const params = new URLSearchParams(window.location.search);

/** Intro (Direction 3) limits. */
export const INTRO_MAX_MS = 60_000;
const INTRO_SPEED = 2;
/** Reduced motion: the static intro shows this one fixed frame. */
const INTRO_STATIC_FRAME = "e018";
const INTRO_SEEN_KEY = "viz.introSeen";

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(INTRO_SEEN_KEY) === "1";
  } catch {
    return false; // storage unavailable: the intro may show again
  }
}
function writeSeen() {
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, "1");
  } catch {
    /* storage unavailable */
  }
}

function initialScenario(): ScenarioKey {
  const s = params.get("scenario");
  return isScenarioKey(s) ? s : "main";
}

type IntroState = { active: false } | { active: true; static: boolean; startedAt: number; pending: boolean };

export function App() {
  const [scenario, setScenario] = useState<ScenarioKey>(initialScenario);
  const source = useMemo(() => createEventSource(scenario), [scenario]);
  const { nodes, events, error } = useEventLog(source);
  // Builder view (Direction 1) is never remembered: every load starts hidden.
  const [builder, setBuilder] = useState(params.get("view") === "builder");
  const [selection, setSelection] = useState<Selection>(null);
  const [thinkingToggle, setThinkingToggle] = useState<boolean | null>(null);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const player = usePlayer(events, source.live);
  const [intro, setIntro] = useState<IntroState>(() => {
    // Storybook frame for inspection/screenshots: ?view=storybook&at=eXXX (static, labelled intro).
    if (params.get("view") === "storybook") return { active: true, static: true, startedAt: Date.now(), pending: false };
    // First load: intro plays once unless the URL asks for a specific view, scenario or event.
    const explicit = params.has("view") || params.has("scenario") || params.has("at");
    if (explicit || readSeen()) return { active: false };
    return { active: true, static: prefersReducedMotion(), startedAt: Date.now(), pending: true };
  });
  const [now, setNow] = useState(Date.now());

  const direction = intro.active ? 3 : builder ? 1 : 2;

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

  // Optional deep link: ?at=e018 starts at that event (first load of the log only).
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || !events.length) return;
    deepLinked.current = true;
    const at = params.get("at");
    if (!at) return;
    const i = events.findIndex((e) => e.id === at);
    if (i >= 0) player.seek(i);
  }, [events, player]);

  // ----- intro (Direction 3): at most 60 s, then Mission Board at e001, paused -----
  const endIntro = useCallback(() => {
    setIntro({ active: false });
    player.setPlaying(false);
    player.setSpeed(1);
    player.seek(0);
  }, [player]);

  const startIntro = useCallback(() => {
    setSelection(null);
    setScenario("main");
    setIntro({ active: true, static: prefersReducedMotion(), startedAt: Date.now(), pending: true });
  }, []);

  // Start the intro once the main scenario's events are loaded.
  useEffect(() => {
    const main = SCENARIOS.main.events;
    // wait until the log holds the main scenario (not a stale log from the other scenario)
    const loaded = events.length === main.length && events[events.length - 1]?.id === main[main.length - 1].id;
    if (!intro.active || !intro.pending || scenario !== "main" || !loaded) return;
    writeSeen();
    setIntro({ ...intro, pending: false, startedAt: Date.now() });
    if (intro.static) {
      const i = events.findIndex((e) => e.id === INTRO_STATIC_FRAME);
      player.setPlaying(false);
      player.seek(Math.max(0, i));
    } else {
      player.seek(0);
      player.setSpeed(INTRO_SPEED);
      player.setPlaying(true);
    }
  }, [intro, scenario, events, player]);

  // 60-second cap (also for the static intro) and a visible countdown.
  useEffect(() => {
    if (!intro.active || intro.pending) return;
    const left = intro.startedAt + INTRO_MAX_MS - Date.now();
    const cap = window.setTimeout(endIntro, Math.max(0, left));
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(cap);
      window.clearInterval(tick);
    };
  }, [intro, endIntro]);

  // ...or until the replay ends, whichever comes first.
  useEffect(() => {
    if (intro.active && !intro.pending && !intro.static && !player.playing && events.length && player.cursor >= events.length - 1) endIntro();
  }, [intro, player.playing, player.cursor, events.length, endIntro]);

  const chooseScenario = useCallback(
    (s: ScenarioKey) => {
      setSelection(null);
      setScenario(s);
      player.setPlaying(false);
      player.seek(0);
      const url = new URL(window.location.href);
      url.searchParams.set("scenario", s);
      window.history.replaceState(null, "", url);
    },
    [player],
  );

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
  const dir = directions.find((d) => d.id === direction) ?? directions[1];
  const introLeft = intro.active && !intro.pending ? Math.min(60, Math.max(0, Math.ceil((intro.startedAt + INTRO_MAX_MS - Math.max(now, intro.startedAt)) / 1000))) : 60;
  const viewName = direction === 2 ? "Mission Board · main portal" : direction === 1 ? "Dev Console · builder view" : "Storybook · intro";

  if (error) return <div className="app-error">Could not load events: {error}</div>;

  return (
    <div
      className={`app dir-${direction} mode-${state.mode.toLowerCase()} ${state.handoffStage ? `handoff-${state.handoffStage}` : ""} ${selection ? "has-drawer" : ""}`}
      data-direction={direction}
      data-scenario={scenario}
    >
      <a className="skip-link" href="#control-room">
        Skip to Control Room
      </a>
      <div className="top-sticky">
        {intro.active && (
          <div className="view-banner intro-banner" role="region" aria-label="Intro">
            <strong>Intro — not proof. Mock replay.</strong>
            <span className="small">
              {intro.static ? "Static intro (reduced motion)." : `Auto-playing the main replay at ${INTRO_SPEED}x.`} Switches to Mission Board in {introLeft}s.
            </span>
            <button type="button" className="btn small intro-skip" onClick={endIntro}>
              Skip intro
            </button>
          </div>
        )}
        {!intro.active && builder && (
          <div className="view-banner builder-banner" role="region" aria-label="Builder view">
            <strong>Builder view — not for demo. Mock replay.</strong>
          </div>
        )}
        <Header
          mode={state.mode}
          modeKey={`${state.mode}`}
          scenario={scenario}
          scenarios={(Object.keys(SCENARIOS) as ScenarioKey[]).map((k) => ({ key: k, label: SCENARIOS[k].label }))}
          onScenario={chooseScenario}
          builder={builder}
          onBuilder={setBuilder}
          onIntro={startIntro}
          introActive={intro.active}
          viewName={`${viewName} · mock replay`}
        />
        <Gate state={state} nodes={nodes} events={events} onSeek={player.seek} onSelect={select} />
        <GateBar gate={state.gate} current={state.current} nodes={nodes} onSelectEvent={(id) => select({ type: "event", id })} />
      </div>

      {!intro.active && isDemoScenario(scenario) && <PresetCards current={scenario} onPick={chooseScenario} />}

      <main className="main">
        <div className="area-thinking">
          <ThinkingPanel state={state} events={events} open={thinkingOpen} onToggle={() => setThinkingToggle(!thinkingOpen)} onSelect={select} />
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
          <TalkTrack
            events={events}
            nodes={nodes}
            cursor={player.cursor}
            onSeek={player.seek}
            reducedMotion={reducedMotion}
            groupByGate={direction === 2}
          />
        </div>
      </main>

      <footer className="app-footer">
        <div>
          <strong>
            Direction {dir.id}: {dir.name}
          </strong>{" "}
          <span className="muted">· {dir.role}</span>
        </div>
        <p className="small muted footer-rationale">{dir.rationale}</p>
        <p className="small muted">
          Keyboard: <kbd>space</kbd> play/pause · <kbd>←</kbd>/<kbd>→</kbd> step · <kbd>Esc</kbd> close details. Mock replay of recorded mock
          data: not a real run. No real credentials, URLs or people.
        </p>
      </footer>

      <DetailDrawer selection={selection} nodes={nodes} events={events} state={state} onClose={() => setSelection(null)} onSelect={select} onSeek={player.seek} />
    </div>
  );
}
