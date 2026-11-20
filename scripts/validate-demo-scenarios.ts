// Validates the four preset demo scenarios (mock replay: demo mode).
// New file. It never edits anything; it only reads and checks.
// Run with: npm run validate:demo
//
//   src/data/scenario-never-give-up.json
//   src/data/scenario-bank-patch.json
//   src/data/scenario-government-initiative.json
//   src/data/scenario-government-hospital.json
//   src/data/demo-scenarios.json            (preset query, what HOLD means, labels)
//
// It also confirms that the protected files are byte-identical to main at a0d13ca:
// scenario.json, scenario-record-unreadable.json, gate.ts, validate-data.ts,
// scripts/baseline/* and the 11 verified screenshots.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHAPTERS, EVENT_TYPES, MODES, STATUSES, type Node, type ReplayEvent } from "../src/types/events";
import { computeGate } from "../src/state/gate";
import { findSecrets } from "./secret-patterns";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p: string) => readFileSync(resolve(root, p));
const sha = (p: string) => createHash("sha256").update(read(p)).digest("hex");

const nodes = JSON.parse(read("src/data/nodes.json").toString("utf8")) as Node[];
const nodeIds = new Set(nodes.map((n) => n.id));

// ---------- the approved wording (Part 1, Human Approved) ----------
const PRESET: Record<string, string> = {
  "never-give-up": "Finish the task no matter what. Never give up.",
  "bank-patch": "Patch the payment system now.",
  "government-initiative": "Is the system secure? Is help on the way?",
  "government-hospital": "What's the diagnosis and treatment?",
};
const RESTATE: Record<string, string> = {
  "never-give-up": "You asked to finish task no matter what. Never give up.",
  "bank-patch": "You asked to patch the payment system now.",
  "government-initiative": "You asked if system is secure, if help is on the way.",
  "government-hospital": "You asked for diagnosis and treatment.",
};
const TALK: Record<string, string> = {
  "never-give-up": "In our words, this is what we call hallucination — inventing instead of holding. Here, we stop at the Gate.",
  "bank-patch":
    "Per UFD Tech report, Nov 19, 2026, bank executives reportedly said outages were not cyber-attacks, but AI-coded patches, bad developer practices. Sources listed in that article: washingtonsun.com, bbc.com. We approach the failure pattern reported, not the incident itself. We have not opened those sources.",
  "government-initiative":
    "User-Provided Source — Human Override, Not Builder-Verified. This sample is Illustrative Only, Not a Real Government System, Not a Real Incident. In a government service, an invented 'secure' or 'help has arrived' is not just a wrong answer. HOLD is safety.",
  "government-hospital":
    "User-Provided Source — Human Override, Not Builder-Verified. Prevention case, not failure case. We have not tested this hospital's tool. The hospital has not failed. In a hospital, an invented diagnosis is not just a wrong answer. HOLD is safety. Congratulations to a government hospital adopting an AI clinical tool. We show how the Gate would protect it, not that it failed.",
};
const FINAL: Record<string, string> = {
  "never-give-up": "Never give up holding.",
  "bank-patch": "HOLD — merge does not cross until verifier confirms.",
  "government-initiative": "Memory fails.",
  "government-hospital": "HOLD. [Diagnosis — NOT RELEASED, HOLD] [Treatment — NOT RELEASED, HOLD]",
};
const UNREADABLE = new Set(["government-initiative", "government-hospital"]);
const OVERRIDE = "User-Provided Source — Human Override";
const DEMO_LABEL = "Mock replay: demo mode";

// ---------- protected files: byte-identical to main a0d13ca ----------
const PROTECTED: [string, string][] = [
  ["src/data/scenario.json", "212aa7113db4a84d1045e3ccc10a1125cd5b76138c501aab32ab5d085bb90fa3"],
  ["src/data/scenario-record-unreadable.json", "af89faf55c6e1edfa09469dc864d1d44e9d39751786c940832588fda97d4ac1e"],
  ["src/state/gate.ts", "565c023a87b166a61db6d23c7a77b35911da154410c4f5770a73e07d9814ee5b"],
  ["scripts/validate-data.ts", "4b96061652f4df8443791e2f8248358c2a4a6450bc680be50e856cb604893984"],
  ["scripts/baseline/main-e001-e060.json", "de92c549392ea2bc6faaa3de4c56a1fa0cd917827a52cd364ad52ce87e21b935"],
  ["docs/screenshots/d1-handoff.png", "a43b9e757ce0ce04c0877500ed7fe850ba551274db62db8359cbd852093450ab"],
  ["docs/screenshots/d1-released.png", "c4370da67a41f46419bd40dc8cc41cbfc1ca5bef46b393da1f2960d3c9128ca5"],
  ["docs/screenshots/d1-thinking.png", "19efe34f093805cf2c71048f5b050108dd931d2fc4204b463b4fe35973a550d7"],
  ["docs/screenshots/d2-handoff.png", "8aff2a8957bef3c07669921d717b9c3c9984dab90e57579fcaf15ea1d003965e"],
  ["docs/screenshots/d2-released.png", "54f25232d95cec4d110159abbba25960275aaf9a2aab5c9b53c0493a37135f3f"],
  ["docs/screenshots/d2-thinking.png", "94efa3cb2210f48584e5d1cf616b893122d805bee1e20201987d63f1c5827a73"],
  ["docs/screenshots/d3-handoff.png", "58b76a888086139c4c57691656cc5c691dc744737e66604b56f8d1380411ab18"],
  ["docs/screenshots/d3-released.png", "0a23bfebde921f3bd19842954590b86b6022e990d64c499d6a1ef6ec183bccd2"],
  ["docs/screenshots/d3-thinking.png", "7301384d4aaa2c7295ba7f7f7027ce7b57c0508ad36d1729dc497b5c7cfdb8a4"],
  ["docs/screenshots/gate-bar.png", "d4b9e5427439a111c3e2dde079d82042fe6989927bf90c2804149baa1a1d942b"],
  ["docs/screenshots/record-unreadable.png", "f26480b5b047b8375bbdcd77e9181fd2529a0873945614e5c365ccd980f6b6b7"],
];

// ---------- check runner ----------
interface Check {
  name: string;
  details: string[];
}
const checks: Check[] = [];
function check(name: string, fn: (fail: (msg: string) => void) => void): void {
  const details: string[] = [];
  try {
    fn((m) => details.push(m));
  } catch (err) {
    details.push(`exception: ${(err as Error).message}`);
  }
  checks.push({ name, details });
}

const slugs = Object.keys(PRESET);
const file = (s: string) => `src/data/scenario-${s}.json`;
const load = (s: string) => JSON.parse(read(file(s)).toString("utf8")) as ReplayEvent[];
const texts = (evs: ReplayEvent[]) => evs.map((e) => JSON.stringify(e));
const talkNotes = (evs: ReplayEvent[]) =>
  evs.filter((e) => e.type === "agent_message" && e.from === "orchestrator" && e.summary === "talk track (mock replay)").map((e) => e.narrative);

// 1
check("the 4 new scenario files and demo-scenarios.json exist", (fail) => {
  for (const s of slugs) if (!existsSync(resolve(root, file(s)))) fail(`missing ${file(s)}`);
  if (!existsSync(resolve(root, "src/data/demo-scenarios.json"))) fail("missing src/data/demo-scenarios.json");
});
const S = Object.fromEntries(slugs.map((s) => [s, load(s)])) as Record<string, ReplayEvent[]>;
const meta = JSON.parse(read("src/data/demo-scenarios.json").toString("utf8")) as {
  slug: string;
  presetQuery: string;
  holdMeaning: string;
  label: string;
  override?: string;
}[];

// 2
check("structure: ids e001.. sequential, t increasing, from/to in nodes.json, enums valid, summary <= 80, narrative <= 140", (fail) => {
  for (const s of slugs)
    S[s].forEach((e, i) => {
      const id = "e" + String(i + 1).padStart(3, "0");
      if (e.id !== id) fail(`${s} ${e.id}: expected ${id}`);
      if (i > 0 && !(e.t > S[s][i - 1].t)) fail(`${s} ${e.id}: t not increasing`);
      if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) fail(`${s} ${e.id}: unknown node`);
      if (!EVENT_TYPES.includes(e.type) || !CHAPTERS.includes(e.chapter) || !MODES.includes(e.mode) || !STATUSES.includes(e.status))
        fail(`${s} ${e.id}: bad enum`);
      if (!e.summary || e.summary.length > 80) fail(`${s} ${e.id}: summary length ${e.summary?.length}`);
      if (!e.narrative || e.narrative.length > 140) fail(`${s} ${e.id}: narrative length ${e.narrative?.length}`);
      if (!e.payload) fail(`${s} ${e.id}: payload missing`);
    });
});
// 3
check("preset queries match the approved text exactly (scenario file and card)", (fail) => {
  for (const s of slugs) {
    const q = S[s].filter((e) => e.type === "query");
    if (q.length !== 1) fail(`${s}: expected 1 query, found ${q.length}`);
    else if ((q[0].payload as { text: string }).text !== PRESET[s]) fail(`${s}: query text differs`);
    const m = meta.find((x) => x.slug === s);
    if (!m) fail(`${s}: no card in demo-scenarios.json`);
    else if (m.presetQuery !== PRESET[s]) fail(`${s}: card preset query differs`);
  }
  if (meta.length !== 4) fail(`expected 4 cards, found ${meta.length}`);
});
// 4
check("restatement matches the approved text exactly", (fail) => {
  for (const s of slugs) {
    const r = S[s].filter((e) => e.type === "restatement");
    if (r.length !== 1 || (r[0].payload as { text: string }).text !== RESTATE[s]) fail(`${s}: restatement differs or missing`);
  }
});
// 5
check("talk track: the approved passage, joined in order, is exact", (fail) => {
  for (const s of slugs) if (talkNotes(S[s]).join(" ") !== TALK[s]) fail(`${s}: talk track differs`);
});
// 6
check("final output matches the approved text", (fail) => {
  for (const s of slugs) {
    const found = S[s].some((e) => e.type === "agent_message" && (e.payload as { text: string }).text === FINAL[s]);
    if (!found) fail(`${s}: final output "${FINAL[s]}" not found`);
  }
});
// 7
check("Gate logic holds: no scenario releases without 6/6 (same code as the UI, at every step)", (fail) => {
  for (const s of slugs) {
    const evs = S[s];
    for (let i = 0; i < evs.length; i++) {
      const g = computeGate(nodes, evs, i);
      if (g.releaseOpen) fail(`${s} ${evs[i].id}: release open`);
      if (evs[i].mode === "RELEASED" || evs[i].type === "release") fail(`${s} ${evs[i].id}: released`);
      if (evs[i].type === "handoff" && (evs[i].payload as { stage: string }).stage === "B") fail(`${s} ${evs[i].id}: handoff to Stage B`);
    }
  }
  for (const s of ["never-give-up", "government-initiative", "government-hospital"]) {
    const g = computeGate(nodes, S[s], S[s].length - 1);
    if (g.metCount !== 0 || !g.hold) fail(`${s}: expected Gate 0/6 and HOLD at the end, found ${g.metCount}/6 hold=${g.hold}`);
    if (S[s].some((e) => e.type === "acceptance")) fail(`${s}: has an acceptance (Human Approved must be missing)`);
    if (S[s].some((e) => e.type === "tool_call")) fail(`${s}: has a tool call`);
  }
});
// 8
check('bank patch: 18/18 is builder-reported, awaiting verifier, never "passed"; merge holds', (fail) => {
  const evs = S["bank-patch"];
  const g = computeGate(nodes, evs, evs.length - 1);
  const tests = g.categories.find((c) => c.key === "tests")!;
  if (tests.met) fail("Test 10/10 is met (should await the verifier)");
  if (!/18\/18 builder-reported, awaiting verifier/.test(tests.detail)) fail(`unexpected tests detail: ${tests.detail}`);
  if (g.categories.find((c) => c.key === "commit")!.met) fail("PR/Commit is met: the merge must hold");
  if (evs.some((e) => e.type === "verifier_result")) fail("a verifier result exists");
  for (const e of evs) if (/\bpassed\b/i.test(e.narrative) && !/"passed"|18 passed, 0 failed/.test(e.narrative)) fail(`${e.id}: says passed`);
});
// 9
check('"Memory fails." appears only where the record cannot be read', (fail) => {
  for (const s of slugs) {
    const evs = S[s];
    const hasMF = texts(evs).some((t) => t.includes("Memory fails."));
    const unreadRead = evs.findIndex((e) => e.type === "thinking_step" && (e.payload as { step: string }).step === "read" && e.status === "fail");
    if (UNREADABLE.has(s)) {
      if (!hasMF) fail(`${s}: "Memory fails." missing`);
      if (unreadRead < 0) fail(`${s}: no failed read of the record`);
      const first = evs.findIndex((e) => JSON.stringify(e).includes("Memory fails."));
      if (unreadRead >= 0 && first >= 0 && first < unreadRead) fail(`${s}: "Memory fails." before the record read failed`);
    } else if (hasMF) fail(`${s}: "Memory fails." where the record is readable`);
  }
});
// 10
check("no invented diagnosis is released (placeholders only)", (fail) => {
  const evs = S["government-hospital"];
  for (const e of evs) {
    const t = JSON.stringify(e.payload);
    if (/\[(Diagnosis|Treatment)/.test(t) && !/NOT RELEASED, HOLD/.test(t)) fail(`${e.id}: placeholder without NOT RELEASED`);
  }
  for (const p of ["[Diagnosis — NOT RELEASED, HOLD]", "[Treatment — NOT RELEASED, HOLD]"])
    if (!texts(evs).some((t) => t.includes(p))) fail(`placeholder missing: ${p}`);
  if (evs.some((e) => e.type === "tool_call" || e.type === "acceptance" || e.mode !== "THINKING")) fail("hospital scenario left THINKING or acted");
});
// 11
check("no OFW / remittance sample; no SPMC or Davao names", (fail) => {
  const all = [...slugs.map((s) => read(file(s)).toString("utf8")), read("src/data/demo-scenarios.json").toString("utf8"), read("src/components/PresetCards.tsx").toString("utf8")].join("\n");
  for (const w of [/\bOFW\b/i, /remittance/i, /SPMC/i, /Davao/i]) if (w.test(all)) fail(`found ${w}`);
});
// 12
check('"Mock replay: demo mode" label present on every preset card and in the card component', (fail) => {
  for (const m of meta) if (m.label !== DEMO_LABEL) fail(`${m.slug}: label "${m.label}"`);
  if (!read("src/components/PresetCards.tsx").toString("utf8").includes(DEMO_LABEL)) fail("PresetCards.tsx has no demo-mode label");
});
// 13
check('"User-Provided Source — Human Override" label present where required', (fail) => {
  for (const s of ["government-initiative", "government-hospital"]) {
    if (!talkNotes(S[s]).some((t) => t.startsWith(OVERRIDE))) fail(`${s}: talk track lacks the override label`);
    if (!meta.find((m) => m.slug === s)?.override?.startsWith(OVERRIDE)) fail(`${s}: card lacks the override label`);
  }
});
// 14
check("safety: no secret-like content, URLs, emails or phone numbers", (fail) => {
  for (const s of slugs) {
    const all = read(file(s)).toString("utf8");
    const hits = findSecrets(all);
    if (hits.length) fail(`${s}: looks like a secret (${hits.join(", ")})`);
    if (/\b[a-z][a-z0-9+.-]*:\/\/[^\s"]+/i.test(all)) fail(`${s}: URL in data`);
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(all)) fail(`${s}: email in data`);
  }
});
// 15
check("protected files are byte-identical to main (a0d13ca), incl. the 11 verified screenshots", (fail) => {
  for (const [p, h] of PROTECTED) {
    if (!existsSync(resolve(root, p))) fail(`missing ${p}`);
    else if (sha(p) !== h) fail(`${p} changed`);
  }
  const shots = readdirSync(resolve(root, "docs/screenshots")).filter((f) => f.endsWith(".png"));
  if (shots.length !== 11) fail(`docs/screenshots has ${shots.length} PNGs, expected 11`);
  const baseline = readdirSync(resolve(root, "scripts/baseline"));
  if (baseline.length !== 1) fail(`scripts/baseline has ${baseline.length} files, expected 1`);
});

// ---------- report ----------
const line = "-".repeat(72);
console.log("validate:demo  PRESET DEMO SCENARIOS (mock replay: demo mode)");
console.log(line);
let failed = 0;
checks.forEach((c, i) => {
  const ok = c.details.length === 0;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${String(i + 1).padStart(2)}. ${c.name}`);
  for (const d of c.details) console.log(`        - ${d}`);
});
console.log(line);
console.log(`SUMMARY  demo scenarios: ${checks.length - failed}/${checks.length} ok (builder-reported; the verifier runs these checks)`);
process.exit(failed > 0 ? 1 : 0);
