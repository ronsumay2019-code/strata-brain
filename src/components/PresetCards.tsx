import { DEMO_SCENARIOS, type DemoScenarioKey } from "../source";

/**
 * Preset demo scenarios (mock replay: demo mode).
 * Shown only while one of the four preset scenarios is open, so the main and
 * "Record unreadable" views stay exactly as verified.
 * Visitors pick a preset query; they cannot type their own (no live AI behind it).
 */
export function PresetCards({ current, onPick }: { current: DemoScenarioKey; onPick: (k: DemoScenarioKey) => void }) {
  return (
    <section className="preset-cards" aria-label="Preset queries (mock replay: demo mode)">
      <div className="preset-cards-head">
        <strong>Preset queries</strong>
        <span className="small muted">Mock replay: demo mode · scripted steps, no live AI · visitors cannot type their own question</span>
      </div>
      <ol className="preset-cards-list">
        {DEMO_SCENARIOS.map((d) => (
          <li key={d.slug}>
            <button
              type="button"
              className={`preset-card ${d.slug === current ? "is-current" : ""}`}
              aria-pressed={d.slug === current}
              onClick={() => onPick(d.slug)}
            >
              <span className="preset-card-title">{d.title}</span>
              <span className="preset-card-query">“{d.presetQuery}”</span>
              <span className="preset-card-hold">
                <b>HOLD:</b> {d.holdMeaning}
              </span>
              {d.override && <span className="preset-card-override">{d.override}</span>}
              <span className="preset-card-label">{d.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
