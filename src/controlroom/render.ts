/**
 * Strata Brain Control Room: the public dashboard (Build 1 Final UI).
 * UI only. It shows the recorded Dev/Test result; it does not read or write the ledger,
 * and it does not change any Gate. Gate 08 is intentionally empty: it is the production boundary.
 */
import "./controlroom.css";
import { FOLDER2_LINE, proofTests } from "./proof";

const RUN = {
  id: "R-DEV-d1d00a76",
  at: "2026-11-30 12:32 UTC",
  tests: 16,
  events: 28,
  files: 12,
};

const ic = {
  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m8 12.3 2.7 2.7L16.2 9.5"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M10 9v6M14 9v6"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  term: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 7 5 5-5 5M12 18h7"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/></svg>`,
  tick: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2.2h8.5A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>`,
  status: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>`,
  run: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>`,
};

const gates: { title: string; detail: string; done: boolean }[] = [
  { title: "PR4 Merged", detail: "Change integrated into the controlled run.", done: true },
  { title: "Supabase Separate Stores", detail: "Ledger isolated from product data.", done: true },
  { title: "Vercel API", detail: "Sole authorized writer for ledger events.", done: true },
  { title: `${RUN.tests} Tests Passed`, detail: "Dev / test suite complete.", done: true },
  { title: "Repro Passed", detail: "Replayed in a separate store: same product hash.", done: true },
  { title: "Provenance Passed", detail: "Verbatim query traced to the product hash.", done: true },
  { title: "Integrity Passed", detail: `Hash chain recomputed across ${RUN.events} events.`, done: true },
  { title: "Production", detail: "Intentionally empty. This is the production boundary.", done: false },
];
const passed = gates.filter((g) => g.done).length;

const folders = [
  { no: "1", name: "Query", line: "Q-STRATA-001 / PR4", state: "ACCEPTED FOR RUN", tone: "green", href: "#cr-query" },
  { no: "2", name: "Proof", line: "Repro Test PASS · Provenance Test PASS", state: "PASS", tone: "green", href: "#cr-proof" },
  { no: "3", name: "Acceptance", line: "Acceptance Made — PR4", state: "HUMAN HELD", tone: "amber", href: "#cr-accept" },
  { no: "4", name: "Evidence", line: `${RUN.files} evidence files · ${RUN.id}`, state: "RECORDED", tone: "cyan", href: "#cr-run" },
  { no: "5", name: "Google — GDP Secured Build", line: "Build 2 · Google PR GDP agents only", state: "HOLD", tone: "amber", href: "#cr-build2" },
];

function html() {
  return `
<div class="cr" data-active="STATUS">
  <div class="cr-frame">
    <header class="cr-top">
      <div class="cr-top-left">
        <div class="cr-id"><img class="brand-logo cr-mark" src="/brand/strata-mark-dark.svg" width="34" height="34" alt="" /><span class="cr-tag">I AM STRATA</span></div>
        <h1 class="cr-title"><span>STRATA <span class="cr-cyan">BRAIN</span></span></h1>
        <p class="cr-sub">CONTROL ROOM · THE SYSTEM INSIDE I AM STRATA</p>
        <p class="cr-motto">One Query, One Acceptance, One Full Run, One Finished Product, Tested.</p>
      </div>
      <div class="cr-top-right cr-live" aria-label="Control / live state">
        <span class="cr-k cyan">CONTROL / LIVE STATE</span>
        <span class="cr-pill green"><i class="dot"></i>LIVE DEV / TEST</span>
        <span class="cr-pill amber">${ic.pause}PRODUCTION EMPTY</span>
        <span class="cr-mode">CONTROL MODE · EVIDENCE FIRST</span>
      </div>
    </header>

    <section class="cr-status" data-panel="STATUS" aria-label="Build status">
      <div class="cr-scard green"><div><span class="cr-k">BUILD 1</span><strong>DEV / TEST PASS</strong></div>${ic.check}</div>
      <div class="cr-scard amber"><div><span class="cr-k">BUILD 1 PRODUCTION</span><strong>HOLD</strong></div>${ic.pause}</div>
      <div class="cr-scard amber"><div><span class="cr-k">BUILD 2 GDP</span><strong>HOLD — GOOGLE AGENTS ONLY</strong></div>${ic.lock}</div>
    </section>

    <section class="cr-folders" data-panel="STATUS" aria-label="Folders">
      ${folders
        .map(
          (f) => `<a class="cr-folder ${f.tone}" href="${f.href}" data-folder="${f.no}">
        <span class="cr-folder-icon">${ic.folder}</span>
        <span class="cr-folder-body"><span class="cr-k">FOLDER ${f.no}</span><strong>${f.name}</strong><span class="cr-folder-line">${f.line}</span></span>
        <span class="cr-folder-state">${f.state}</span>
      </a>`,
        )
        .join("")}
    </section>

    <section class="cr-proofrow" data-panel="PROOF" id="cr-proof" aria-labelledby="cr-proof-h">
      <div class="cr-colhead"><span class="cr-no">FOLDER 2 /</span><h2 id="cr-proof-h">PROOF · REPRO TEST + PROVENANCE TEST</h2><span class="cr-meta">BUILD 1 · DEV / TEST</span></div>
      <p class="cr-muted cr-proof-line">${FOLDER2_LINE}</p>
      ${proofTests({
        repro: { label: "RECORDED PASS", tone: "green", note: `Recorded Dev/Test run ${RUN.id}, ${RUN.at}: replayed in a separate store, same run shape, same product hash, same ${RUN.tests} tests passed.` },
        provenance: { label: "RECORDED PASS", tone: "green", note: `Recorded Dev/Test run ${RUN.id}, ${RUN.at}: verbatim query traced to the product hash over an unbroken hash chain. The live NOW check (source and link open now) is not wired yet; it comes with Gate as code, which needs its own acceptance.` },
      })}
    </section>

    <div class="cr-grid">
      <div class="cr-col" data-panel="STATUS">
        <div class="cr-colhead"><span class="cr-no">01 /</span><h2>ONE QUERY</h2><span class="cr-pill cyan sm">GATE</span></div>
        <article class="cr-card" id="cr-query">
          <div class="cr-cardbar"><span class="cr-k">EXAMPLE QUERY</span><span class="cr-icon cyan">${ic.term}</span></div>
          <div class="cr-cardbody">
            <span class="cr-k">QUERY ID</span>
            <p class="cr-qid">Q-STRATA-001 / PR4</p>
            <p class="cr-qtext">Run the full controlled Build 1 sequence in Dev / Test and prove it before any production move.</p>
            <p class="cr-quote">Scope is fixed at intake. The run cannot expand, reinterpret, or skip evidence.</p>
            <div class="cr-row"><span class="cr-k">STATUS</span><span class="cr-pill green sm">${ic.tick}ACCEPTED FOR RUN</span></div>
          </div>
        </article>
        <article class="cr-card amber-card" id="cr-accept">
          <div class="cr-acc-head">${ic.shield}<h3>ONE ACCEPTANCE</h3></div>
          <div class="cr-acc-box">
            <span class="cr-acc-check">${ic.tick}</span>
            <div><strong>Acceptance Made — PR4</strong><p>PR4 is the controlled change under review.</p></div>
          </div>
          <p class="cr-acc-note">Only Ron can say ACCEPTANCE MADE. Human holds acceptance.</p>
        </article>
      </div>

      <div class="cr-col" data-panel="RUN">
        <div class="cr-colhead"><span class="cr-no">02 /</span><h2>ONE FULL RUN</h2><span class="cr-meta">BUILD 1 · DEV / TEST</span></div>
        <article class="cr-card" id="cr-run">
          <div class="cr-cardbody">
            <span class="cr-k">RUN COMPLETION</span>
            <div class="cr-row"><p class="cr-count"><b>${passed}</b> /${gates.length} gates</p><span class="cr-pill amber sm">GATE 08 · HOLD</span></div>
            <div class="cr-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${gates.length}" aria-valuenow="${passed}"><i style="width:${(passed / gates.length) * 100}%"></i></div>
            <p class="cr-cap">Seven evidence gates passed. Gate 08 is intentionally empty — it is the production boundary.</p>
            <ol class="cr-gates">
              ${gates
                .map(
                  (g, i) => `<li class="${g.done ? "done" : "empty"}">
                <span class="cr-gmark">${g.done ? ic.check : ""}</span>
                <div><strong>${g.title}</strong><p>${g.detail}</p></div>
                <span class="cr-gno">0${i + 1}</span>
              </li>`,
                )
                .join("")}
            </ol>
            <p class="cr-cap small">Recorded Dev/Test run ${RUN.id}, ${RUN.at}. The ledger itself is private.</p>
          </div>
        </article>
      </div>

      <div class="cr-col" data-panel="PROOF">
        <div class="cr-colhead"><span class="cr-no">03 /</span><h2>ONE FINISHED PRODUCT</h2><span class="cr-pill red sm">EMPTY PROD</span></div>
        <article class="cr-card" id="cr-build1">
          <div class="cr-cardbody">
            <div class="cr-row"><span class="cr-k cyan">BUILD 1</span><span class="cr-pill green sm">DEV / TEST PASS</span></div>
            <h3 class="cr-h3">Supabase + Vercel</h3>
            <p class="cr-muted">Controlled Dev / Test build. Production is not a copy of a passing test — it needs its own acceptance.</p>
            <div class="cr-kv"><span>Dev / Test</span><b class="green">PASS</b></div>
            <div class="cr-kv amber-row"><span>Production</span><b class="amber">HOLD — STORE EMPTY</b></div>
          </div>
        </article>
        <article class="cr-card amber-card" id="cr-build2">
          <div class="cr-cardbody">
            <div class="cr-row"><span class="cr-k amber">BUILD 2 · GDP</span><span class="cr-pill amber sm">HOLD</span></div>
            <h3 class="cr-h3">GDP Secured Build</h3>
            <p class="cr-muted amber-text">Google PR GDP Agents Only. No execution outside that boundary.</p>
            <span class="cr-k">STACK</span>
            <p class="cr-muted">Separate build. Not started. Waits until Build 1 is finished. No mixing with Build 1.</p>
          </div>
        </article>
      </div>
    </div>

    <footer class="cr-foot">
      <p><b>Agent workflow</b> does the work. <b>Agents send events.</b> <b>Strata</b> holds acceptance, the ledger and the proof.</p>
      <p class="cr-muted">Phone and laptop: same system.</p>
      <p class="cr-links"><a href="/control-room/">Sign On</a></p>
    </footer>
  </div>

  <nav class="cr-tabbar" aria-label="Sections">
    <button type="button" data-go="STATUS" aria-selected="true">${ic.status}<span>STATUS</span></button>
    <button type="button" data-go="RUN" aria-selected="false">${ic.run}<span>RUN</span></button>
    <button type="button" data-go="PROOF" aria-selected="false">${ic.shield}<span>PROOF</span></button>
  </nav>
</div>`;
}

export function renderControlRoom(root: HTMLElement) {
  document.title = "Strata Brain Control Room";
  document.documentElement.classList.add("cr-doc");
  root.innerHTML = html();
  const cr = root.querySelector<HTMLElement>(".cr")!;
  const setTab = (t: string) => {
    cr.dataset.active = t;
    cr.querySelectorAll<HTMLButtonElement>(".cr-tabbar button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.go === t)));
    window.scrollTo(0, 0);
    cr.querySelector<HTMLElement>(".cr-frame")!.scrollTop = 0;
  };
  cr.querySelectorAll<HTMLButtonElement>(".cr-tabbar button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.go!)));
  // On the phone, a folder link opens the tab that holds its section.
  cr.querySelectorAll<HTMLAnchorElement>(".cr-folder").forEach((a) =>
    a.addEventListener("click", (ev) => {
      const target = cr.querySelector<HTMLElement>(a.getAttribute("href")!);
      const panel = target?.closest<HTMLElement>("[data-panel]")?.dataset.panel;
      if (!target || !panel) return;
      ev.preventDefault();
      if (window.matchMedia("(max-width: 899px)").matches) setTab(panel);
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }),
  );
}
