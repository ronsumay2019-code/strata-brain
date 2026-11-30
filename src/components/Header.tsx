import { MODES, type Mode } from "../types/events";
import type { ScenarioKey } from "../source";

export interface DirectionMeta {
  id: number;
  name: string;
  role: string;
  tagline: string;
  rationale: string;
}

const MODE_HINT: Record<Mode, string> = {
  THINKING: "The Governing brain is thinking; nothing is built yet",
  ACCEPTED: "The user accepted; building and testing in Stage A",
  RELEASED: "Released to live (Stage B)",
};

export function Header(props: {
  mode: Mode;
  modeKey: string;
  scenario: ScenarioKey;
  scenarios: { key: ScenarioKey; label: string }[];
  onScenario: (s: ScenarioKey) => void;
  builder: boolean;
  onBuilder: (on: boolean) => void;
  onIntro: () => void;
  introActive: boolean;
  viewName: string;
}) {
  const { mode } = props;
  const idx = MODES.indexOf(mode);
  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand-title">Strata Brain</span>
        <span className="brand-motto">One Query, One Acceptance, One Full Run, One Finished Product, Tested.</span>
        <span className="brand-sub">{props.viewName}</span>
      </div>

      <div className="mode-indicator" role="status" aria-live="polite" aria-label={`Brain mode: ${mode}`}>
        <div key={props.modeKey} className={`mode-badge mode-${mode.toLowerCase()}`}>
          <span className="mode-badge-label">Brain mode</span>
          <span className="mode-badge-value">{mode}</span>
        </div>
        <ol className="mode-stepper" aria-label="Mode steps">
          {MODES.map((m, i) => (
            <li
              key={m}
              className={`mode-step mode-${m.toLowerCase()} ${i < idx ? "is-past" : ""} ${i === idx ? "is-current" : ""}`}
              aria-current={i === idx ? "step" : undefined}
            >
              <span className="mode-step-num">{i + 1}</span>
              <span className="mode-step-name">{m}</span>
            </li>
          ))}
        </ol>
        <span className="mode-hint">{MODE_HINT[mode]}</span>
      </div>

      <div className="header-controls">
        <label className="scenario-pick">
          <span className="small muted">Scenario</span>
          <select value={props.scenario} onChange={(e) => props.onScenario(e.target.value as ScenarioKey)} disabled={props.introActive}>
            {props.scenarios.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <span className="demo-label" title="The demo scenario is a replay of recorded sample events, not a real run.">
          Mock Replay
        </span>
        <a className="btn btn-ghost small control-room-link" href="/control-room/">
          Control Room
        </a>
        <button type="button" className="btn btn-ghost small intro-btn" onClick={props.onIntro} disabled={props.introActive}>
          Intro
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={props.builder}
          className={`builder-switch ${props.builder ? "is-on" : ""}`}
          onClick={() => props.onBuilder(!props.builder)}
          disabled={props.introActive}
          title="Builder view (Dev Console). Not for demo."
        >
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
          Builder view
        </button>
      </div>
    </header>
  );
}
