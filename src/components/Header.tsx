import { MODES, type Mode } from "../types/events";

export interface DirectionMeta {
  id: number;
  name: string;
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
  directions: DirectionMeta[];
  direction: number;
  onDirection: (id: number) => void;
  sourceLabel: string;
}) {
  const { mode, directions, direction } = props;
  const idx = MODES.indexOf(mode);
  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand-title">Agent Flow Visualizer</span>
        <span className="brand-sub">two-layer agent system · {props.sourceLabel}</span>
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

      <div className="direction-switch" role="group" aria-label="Design direction">
        {directions.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`dir-btn ${d.id === direction ? "is-on" : ""}`}
            aria-pressed={d.id === direction}
            onClick={() => props.onDirection(d.id)}
            title={d.tagline}
          >
            <span className="dir-num">{d.id}</span> {d.name}
          </button>
        ))}
      </div>
    </header>
  );
}
