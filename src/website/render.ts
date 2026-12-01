/**
 * Strata Brain public website ("Website Aligned"). No login. For CTOs.
 * Static content only: it reads no ledger and shows no private data.
 */
import "../controlroom/controlroom.css";
import "./website.css";
import ronPhoto from "./assets/ron-sumay.webp";
import { FOLDER2_LINE, proofTests } from "../controlroom/proof";

const ic = {
  folder: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2.2h8.5A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M10 9v6M14 9v6"/></svg>`,
  read: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  restate: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/></svg>`,
  hold: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  x: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
};

const steps: { t: string; d: string; tone?: string }[] = [
  { t: "Query", d: "One full-window query. A file or image only if needed. An empty query is refused." },
  { t: "Three Directions", d: "The agent offers Directions A, B and C. No acceptance yet. No build yet." },
  { t: "Full Specs", d: "The agent keeps asking until the specs are complete: what will be built, what will not, what evidence = PASS, which backend, tools and logs." },
  { t: "Direction Selected", d: "You select one direction. Only one." },
  { t: "Restate Contract", d: "The agent pauses, reads, restates the Acceptance Contract and holds: Query ID, direction, full specs, evidence = PASS." },
  { t: "ACCEPTANCE MADE", d: "You say ACCEPTANCE MADE or HOLD. No acceptance, no execution.", tone: "amber" },
  { t: "One Full Build, One Run", d: "One full build, one run, no interruption. No changing direction and no adding specs mid-build.", tone: "green" },
  { t: "Interruption = New Query", d: "If the run is interrupted, the direction or specs change, or the agent restarts, that run is dead. A new Query ID and a new contract start. The old run is never resumed.", tone: "red" },
];

const folders = [
  { no: "1", name: "Query", line: "The one query, with its Query ID. Nothing starts without it.", tone: "cyan" },
  { no: "2", name: "Proof", line: FOLDER2_LINE, tone: "green" },
  { no: "3", name: "Acceptance", line: "The restated contract and the human's ACCEPTANCE MADE, recorded word for word.", tone: "amber" },
  { no: "4", name: "Evidence", line: "Test results, logs and the backend touch log for the one run.", tone: "cyan" },
  { no: "5", name: "Google — GDP Secured Build", line: "Google agents only. A separate build, kept apart from Build 1.", tone: "amber" },
];

const nots = [
  ["Not a story", "Every claim on the dashboard is tied to a recorded run, a test result or a hash."],
  ["Not guessing", "The agent does not start from a guess. It asks until the specs are complete."],
  ["Not autonomous", "Nothing builds without a human's ACCEPTANCE MADE."],
  ["Not a restart loop", "An interrupted run is never patched or resumed. It ends, and a new query begins."],
];


/** Ron's experience, in his words and in plain language. No dates, pay, client names or numbers beyond what he gave. */
const experience: { id: string; org: string; role: string; meta: string; lines: string[]; terms: [string, string][] }[] = [
  {
    id: "victory-rock",
    org: "Victory Rock Capital",
    role: "Senior Software Engineer",
    meta: "3 years · Real estate project development",
    lines: ["Built the company’s systems: website, portals, outreach system, command center and GoHighLevel. Everything automated, AI-enabled."],
    terms: [
      ["Website", "where clients see the projects."],
      ["Portals", "where clients log in."],
      ["Outreach", "reaches buyers automatically."],
      ["Command center", "one screen where the owner sees everything."],
      ["GoHighLevel", "follow-up and sales."],
      ["Automated", "no manual typing every time."],
      ["AI-enabled", "AI helps draft, sort and check. A human approves."],
    ],
  },
  {
    id: "myjoyai",
    org: "MyJoyAI",
    role: "One of two core engineers",
    meta: "Launched in June",
    lines: [
      "Same CEO and owner. A funded project to compete with ChatGPT, Claude and Grok.",
      "Just two of us: the CTO in America, and me, the other lead engineer, in the Philippines.",
      "Laid the foundation and built the AI platform, from zero to launch.",
    ],
    terms: [["Foundation", "the base the whole AI stands on."]],
  },
  {
    id: "i-am-strata",
    org: "I Am Strata / Strata Brain",
    role: "Founder",
    meta: "Davao City, Philippines",
    lines: ["One Query, One Acceptance, One Full Run, One Finished Product, Tested."],
    terms: [
      ["Gate", "Pause, Read, Restate, Hold until Acceptance Made."],
      ["Proof", "Repro Test + Provenance Test."],
    ],
  },
];

function html() {
  return `
<div class="ws">
  <header class="ws-nav">
    <a class="ws-brand" href="#top"><img class="brand-logo ws-mark" src="/brand/strata-mark-dark.svg" width="30" height="30" alt="" /><span class="cr-tag">I AM STRATA</span><b>STRATA <span class="cr-cyan">BRAIN</span></b></a>
    <nav aria-label="Sections">
      <a href="#how">How It Works</a><a href="#gate">Gate</a><a href="#folders">Folders</a><a href="#proof">Proof</a><a href="#who">Who It's For</a><a href="#not">What It's Not</a><a href="#bio">Bio</a>
    </nav>
  </header>

  <main id="top">
    <section class="ws-hero">
      <img class="brand-logo ws-logo" src="/brand/i-am-strata-stacked-dark.svg" width="232" height="186" alt="I Am Strata" />
      <p class="ws-kicker">Strata Brain is the system inside · acceptance, ledger and proof for agent work</p>
      <h1>One Query, One Acceptance, One Full Run, One Finished Product, <span class="cr-cyan">Tested.</span></h1>
      <p class="ws-lede">Agents do the work. Strata makes sure they build the one thing a human accepted, in one run, and proves it with evidence.</p>
      <div class="ws-hero-row">
        <a class="ws-btn" href="#how">See how it works ${ic.arrow}</a>
        <span class="cr-pill amber"><i class="dot"></i>Human holds acceptance</span>
      </div>
    </section>

    <section class="ws-sec" id="how" aria-labelledby="how-h">
      <div class="ws-head"><span class="cr-no">01 /</span><h2 id="how-h">How It Works</h2></div>
      <ol class="ws-steps">
        ${steps
          .map(
            (s, i) => `<li class="ws-step ${s.tone ?? ""}">
          <span class="ws-step-no">${String(i + 1).padStart(2, "0")}</span>
          <div><h3>${s.t}</h3><p>${s.d}</p></div>
        </li>`,
          )
          .join("")}
      </ol>
    </section>

    <section class="ws-sec" id="gate" aria-labelledby="gate-h">
      <div class="ws-head"><span class="cr-no">02 /</span><h2 id="gate-h">The Gate</h2></div>
      <p class="ws-sub">Before any build, the agent stops at the Gate. The Gate is not against the agent. It protects the agent from guessing.</p>
      <div class="ws-gate">
        <div class="ws-gate-item"><span>${ic.pause}</span><h3>Pause</h3><p>Stop before acting.</p></div>
        <div class="ws-gate-item"><span>${ic.read}</span><h3>Read</h3><p>Read the query and the full specs.</p></div>
        <div class="ws-gate-item"><span>${ic.restate}</span><h3>Restate</h3><p>Restate the Acceptance Contract.</p></div>
        <div class="ws-gate-item hold"><span>${ic.hold}</span><h3>Hold</h3><p>Hold until ACCEPTANCE MADE.</p></div>
      </div>
    </section>

    <section class="ws-sec" id="folders" aria-labelledby="folders-h">
      <div class="ws-head"><span class="cr-no">03 /</span><h2 id="folders-h">Five Folders</h2></div>
      <p class="ws-sub">Every run leaves the same five folders behind.</p>
      <div class="ws-folders">
        ${folders
          .map(
            (f) => `<article class="ws-folder ${f.tone}" data-folder="${f.no}">
          <span class="ws-folder-icon">${ic.folder}</span>
          <span class="cr-k">FOLDER ${f.no}</span>
          <h3>${f.name}</h3>
          <p>${f.line}</p>
        </article>`,
          )
          .join("")}
      </div>
      <div class="ws-proof" id="proof" aria-labelledby="proof-h">
        <h3 class="ws-proof-h" id="proof-h">Folder 2 — Proof</h3>
        <p class="ws-sub">${FOLDER2_LINE}</p>
        ${proofTests()}
      </div>
    </section>

    <section class="ws-sec ws-two" aria-label="Who it's for and what it's not">
      <div id="who">
        <div class="ws-head"><span class="cr-no">04 /</span><h2>Who It's For</h2></div>
        <div class="ws-card">
          <h3>Everyone who visits</h3>
          <p>Anyone who wants agent work they can trust: one accepted scope, one run, and evidence that holds up.</p>
          <ul class="ws-list">
            <li><b>CTOs and tech leads:</b> sign off on agent work with Repro and Provenance behind it.</li>
            <li><b>Teams and builders:</b> know exactly what will be built, what will not, and what counts as PASS.</li>
            <li><b>Owners and clients:</b> see who accepted what, and when, in plain words.</li>
          </ul>
        </div>
      </div>
      <div id="not">
        <div class="ws-head"><span class="cr-no">05 /</span><h2>What It's Not</h2></div>
        <ul class="ws-nots">
          ${nots.map(([t, d]) => `<li><span class="ws-x">${ic.x}</span><div><h3>${t}</h3><p>${d}</p></div></li>`).join("")}
        </ul>
      </div>
    </section>
    <section class="ws-sec ws-bio" id="bio" aria-labelledby="bio-h">
      <div class="ws-head"><span class="cr-no">06 /</span><h2 id="bio-h">Bio / Experience</h2></div>
      <div class="ws-card ws-bio-card">
        <img class="ws-bio-photo" src="${ronPhoto}" width="120" height="120" alt="Ron Sumay" loading="lazy" decoding="async" />
        <div>
          <h3>Ron Sumay</h3>
          <p>Founder, I Am Strata</p>
          <p class="ws-bio-place">Davao City, Philippines</p>
          <p class="ws-bio-role">Senior Software Engineer, 3 years at Victory Rock Capital</p>
        </div>
      </div>
      <ol class="ws-exp" aria-label="Experience">
        ${experience
          .map(
            (e) => `<li class="ws-card ws-exp-item" data-exp="${e.id}">
          <div class="ws-exp-head"><h3>${e.org}</h3><span class="cr-k">${e.meta}</span></div>
          <p class="ws-exp-role">${e.role}</p>
          ${e.lines.map((l) => `<p>${l}</p>`).join("")}
          ${e.terms.length ? `<dl class="ws-exp-terms">${e.terms.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>` : ""}
        </li>`,
          )
          .join("")}
      </ol>
    </section>
  </main>

  <footer class="ws-foot">
    <p><b>I Am Strata</b> · Strata Brain is the system inside · One Query, One Acceptance, One Full Run, One Finished Product, Tested.</p>
    <p class="cr-muted">Agent workflow does the work. Agents send events. Strata holds acceptance, the ledger and the proof.</p>
  </footer>
</div>`;
}

export function renderWebsite(root: HTMLElement) {
  document.title = "I Am Strata · Strata Brain";
  document.documentElement.classList.add("cr-doc");
  root.innerHTML = html();
}
