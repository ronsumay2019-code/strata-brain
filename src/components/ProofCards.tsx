/**
 * Mission Board proof cards. These show the recorded Build 1 results from the private ledger.
 * The ledger itself stays private at its own address; this public page only shows the recorded summary.
 */
const RECORDED = {
  run: "R-DEV-d1d00a76",
  at: "2026-11-30 12:32 UTC",
  tests: 16,
  events: 28,
};

export function ProofCards() {
  return (
    <section className="proof-cards" aria-label="Build 1 proof">
      <article className="proof-card is-pass" data-testid="proof-devtest">
        <div className="proof-head">
          <span className="proof-env">Dev/Test</span>
          <span className="proof-state">PASS</span>
        </div>
        <ul className="proof-list">
          <li>✓ {RECORDED.tests} tests passed</li>
          <li>✓ Repro passed</li>
          <li>✓ Provenance passed</li>
          <li>✓ {RECORDED.events}-event integrity passed</li>
        </ul>
        <p className="proof-note small">
          Recorded run <span className="mono">{RECORDED.run}</span>, {RECORDED.at}.
        </p>
      </article>
      <article className="proof-card is-hold" data-testid="proof-production">
        <div className="proof-head">
          <span className="proof-env">Production</span>
          <span className="proof-state">HOLD</span>
        </div>
        <ul className="proof-list">
          <li>Store empty: 0 events</li>
          <li>Not run. Waits for ACCEPTANCE MADE for Production.</li>
          <li>Dev/Test PASS does not carry over.</li>
        </ul>
        <p className="proof-note small">Only Ron can say ACCEPTANCE MADE. Human holds acceptance.</p>
      </article>
    </section>
  );
}
