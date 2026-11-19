// Validates src/data/nodes.json and both scenarios (all mock replay data):
//   1. Main scenario        src/data/scenario.json                  (22 checks)
//   2. "Record unreadable"  src/data/scenario-record-unreadable.json (its own checks)
// Run with: npm run validate:data
// Prints a separate report for each scenario and exits non-zero if either fails.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CHAPTERS,
  EVENT_TYPES,
  MODES,
  NODE_KINDS,
  STATUSES,
  THINKING_STEPS,
  type EventType,
  type Mode,
  type Node,
  type PayloadMap,
  type ReplayEvent,
} from "../src/types/events";
import { computeGate, crossesGate } from "../src/state/gate";
import { findSecrets } from "./secret-patterns";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const nodes = JSON.parse(readFileSync(resolve(root, "src/data/nodes.json"), "utf8")) as Node[];
const events = JSON.parse(readFileSync(resolve(root, "src/data/scenario.json"), "utf8")) as ReplayEvent[];
const unreadable = JSON.parse(readFileSync(resolve(root, "src/data/scenario-record-unreadable.json"), "utf8")) as ReplayEvent[];
const baseline = JSON.parse(readFileSync(resolve(root, "scripts/baseline/main-e001-e060.json"), "utf8")) as {
  events: { id: string; sha256: string }[];
};

interface Check {
  name: string;
  ok: boolean;
  details: string[];
}
const mainChecks: Check[] = [];
const unreadableChecks: Check[] = [];
let checks: Check[] = mainChecks; // the list `check` currently appends to
function check(name: string, fn: (fail: (msg: string) => void) => void): void {
  const details: string[] = [];
  try {
    fn((msg) => details.push(msg));
  } catch (err) {
    details.push(`exception: ${(err as Error).message}`);
  }
  checks.push({ name, ok: details.length === 0, details });
}

const nodeIds = new Set(nodes.map((n) => n.id));
const nodeById = new Map(nodes.map((n) => [n.id, n]));
const pay = <T extends EventType>(e: ReplayEvent) => (e.payload ?? {}) as PayloadMap[T];

// ---------- nodes ----------
check("nodes: unique ids, valid kind/layer, field rules", (fail) => {
  const seen = new Set<string>();
  for (const n of nodes) {
    if (seen.has(n.id)) fail(`duplicate node id ${n.id}`);
    seen.add(n.id);
    if (!NODE_KINDS.includes(n.kind)) fail(`${n.id}: unknown kind ${n.kind}`);
    if (n.layer !== "gate" && n.layer !== "control_room") fail(`${n.id}: bad layer ${n.layer}`);
    if (!n.label) fail(`${n.id}: missing label`);
    if (n.stage && n.layer !== "control_room") fail(`${n.id}: stage only allowed on control-room nodes`);
    if (n.stage && n.stage !== "A" && n.stage !== "B") fail(`${n.id}: bad stage ${n.stage}`);
    if (n.model && n.kind !== "brain" && n.kind !== "agent") fail(`${n.id}: model only allowed on brains/agents`);
    if (n.credential !== undefined && (n.kind !== "connector" || n.credential !== "vault"))
      fail(`${n.id}: credential must be "vault" and only on connectors`);
    const allowed = new Set(["id", "kind", "label", "layer", "stage", "model", "credential"]);
    for (const k of Object.keys(n)) if (!allowed.has(k)) fail(`${n.id}: unexpected field ${k}`);
  }
  const kinds = new Set(nodes.map((n) => n.kind));
  for (const k of NODE_KINDS) if (!kinds.has(k)) fail(`no node of kind ${k}`);
  for (const id of ["user", "orchestrator", "verifier-1", "verifier-2", "verifier-3", "brain-governing", "brain-builder"])
    if (!nodeIds.has(id)) fail(`required node ${id} missing`);
});

// ---------- basic event fields ----------
// Range 45-63: 60 original events + exception A1 (e061) + the appended verifier pair (e062, e063).
check("events: count between 45 and 63", (fail) => {
  if (events.length < 45 || events.length > 63) fail(`found ${events.length} events`);
});

const counts = new Map<EventType, number>();
for (const e of events) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);

check("events: every EventType appears at least once", (fail) => {
  for (const t of EVENT_TYPES) if (!counts.get(t)) fail(`missing type ${t}`);
  for (const t of counts.keys()) if (!EVENT_TYPES.includes(t)) fail(`unknown type ${t}`);
});

// Appended events and where they must sit (each is placed right after the given event).
const APPENDED: { id: string; after: string }[] = [
  { id: "e061", after: "e047" }, // exception A1: commit + PR (mock)
  { id: "e062", after: "e054" }, // verifier-1 check: "All tests that ran passed"
  { id: "e063", after: "e062" }, // its verifier_result
];
check("events: ids unique; e001-e060 unchanged and in order; e061-e063 are the only appended ids, at their stated positions", (fail) => {
  const ids = events.map((e) => e.id);
  if (new Set(ids).size !== ids.length) fail("duplicate ids");
  // e001-e060 unchanged: byte-identical to commit 6029daf (sha256 of each event's JSON).
  const original = events.filter((e) => !APPENDED.some((a) => a.id === e.id));
  if (original.length !== baseline.events.length) fail(`expected ${baseline.events.length} original events, found ${original.length}`);
  original.forEach((e, i) => {
    const b = baseline.events[i];
    if (!b) return;
    if (e.id !== b.id) fail(`original event #${i + 1}: id ${e.id}, expected ${b.id} (order changed)`);
    const h = createHash("sha256").update(JSON.stringify(e)).digest("hex");
    if (h !== b.sha256) fail(`${e.id} differs from the original at 6029daf`);
  });
  // Only the stated appended ids, each right after its anchor.
  const extra = ids.filter((id) => !baseline.events.some((b) => b.id === id));
  const allowed = APPENDED.map((a) => a.id);
  for (const id of extra) if (!allowed.includes(id)) fail(`unexpected appended id ${id}`);
  for (const a of APPENDED) {
    const i = ids.indexOf(a.id);
    if (i < 0) fail(`appended id ${a.id} missing`);
    else if (ids[i - 1] !== a.after) fail(`${a.id} must come right after ${a.after}, found after ${ids[i - 1]}`);
  }
});

check("events: t strictly increasing", (fail) => {
  for (let i = 1; i < events.length; i++)
    if (!(events[i].t > events[i - 1].t)) fail(`${events[i].id}: t=${events[i].t} not > ${events[i - 1].t}`);
  if (events.length && events[0].t < 0) fail("first t is negative");
});

check("events: from/to resolve to nodes.json", (fail) => {
  for (const e of events) {
    if (!nodeIds.has(e.from)) fail(`${e.id}: from "${e.from}" not in nodes.json`);
    if (!nodeIds.has(e.to)) fail(`${e.id}: to "${e.to}" not in nodes.json`);
  }
});

check("events: enum fields valid; summary <= 80, narrative <= 140", (fail) => {
  for (const e of events) {
    if (!CHAPTERS.includes(e.chapter)) fail(`${e.id}: bad chapter ${e.chapter}`);
    if (!MODES.includes(e.mode)) fail(`${e.id}: bad mode ${e.mode}`);
    if (!STATUSES.includes(e.status)) fail(`${e.id}: bad status ${e.status}`);
    if (!e.summary || e.summary.length > 80) fail(`${e.id}: summary length ${e.summary?.length ?? 0}`);
    if (!e.narrative || e.narrative.length > 140) fail(`${e.id}: narrative length ${e.narrative?.length ?? 0}`);
  }
});

check("events: chapters appear in outline order", (fail) => {
  let last = -1;
  for (const e of events) {
    const idx = CHAPTERS.indexOf(e.chapter);
    if (idx < last) fail(`${e.id}: chapter ${e.chapter} after ${CHAPTERS[last]}`);
    last = Math.max(last, idx);
  }
  const seen = new Set(events.map((e) => e.chapter));
  for (const c of CHAPTERS) if (!seen.has(c)) fail(`chapter ${c} has no events`);
});

// ---------- payload shapes ----------
const isStr = (v: unknown) => typeof v === "string" && v.length > 0;
const isStrArr = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
type ShapeCheck = (p: Record<string, unknown>, e: ReplayEvent) => string[];
const shapes: Record<EventType, ShapeCheck> = {
  query: (p) => req(p, ["queryId", "text", "submittedBy"]),
  mode_change: (p) =>
    [!MODES.includes(p.from as Mode) && "from must be a Mode", !MODES.includes(p.to as Mode) && "to must be a Mode"].filter(
      Boolean,
    ) as string[],
  thinking_step: (p) => {
    const out: string[] = [];
    if (!THINKING_STEPS.includes(p.step as never)) out.push(`bad step ${String(p.step)}`);
    if (p.items !== undefined && !isStrArr(p.items)) out.push("items must be string[]");
    if (p.inRecord !== undefined && !isStrArr(p.inRecord)) out.push("inRecord must be string[]");
    if (p.notInRecord !== undefined && !isStrArr(p.notInRecord)) out.push("notInRecord must be string[]");
    if (p.step === "read" && !isStrArr(p.items)) out.push("read needs items");
    if (p.step === "inspect" && !isStrArr(p.items)) out.push("inspect needs items");
    if (p.step === "analyze" && (!isStrArr(p.inRecord) || !isStrArr(p.notInRecord))) out.push("analyze needs inRecord and notInRecord");
    if (p.step === "dissect") {
      const parts = p.parts as unknown[];
      if (!Array.isArray(parts) || parts.length === 0) out.push("dissect needs parts");
      else
        for (const part of parts as Record<string, unknown>[])
          if (!isStr(part.text) || typeof part.known !== "boolean") out.push("part needs text and known:boolean");
    }
    return out;
  },
  options_presented: (p) => {
    const opts = p.options as Record<string, unknown>[];
    if (!Array.isArray(opts)) return ["options must be an array"];
    const out: string[] = [];
    if (opts.length !== 3) out.push(`exactly 3 options required, found ${opts.length}`);
    for (const o of opts) {
      out.push(...req(o, ["id", "title", "reasoning"]));
      if (!isStrArr(o.sources)) out.push(`option ${String(o.id)}: sources must be string[]`);
    }
    if (new Set(opts.map((o) => o.id)).size !== opts.length) out.push("option ids must be unique");
    return out;
  },
  option_selected: (p) => req(p, ["optionId"]),
  restatement: (p) => [...req(p, ["restatementId", "optionId", "text"]), ...(typeof p.revision === "number" ? [] : ["revision must be a number"])],
  acceptance: (p) => [...req(p, ["restatementId", "by"]), ...decision(p.decision)],
  handoff: (p) => [...(p.stage === "A" || p.stage === "B" ? [] : ["stage must be A or B"]), ...req(p, ["to"]), ...(nodeIds.has(String(p.to)) ? [] : [`handoff.to "${String(p.to)}" not a node`])],
  agent_message: (p) => req(p, ["text"]),
  tool_call: (p) => req(p, ["tool"]),
  tool_result: (p) => req(p, ["tool"]),
  connector_call: (p) => req(p, ["connector", "action"]),
  connector_result: (p) => req(p, ["connector", "action"]),
  api_request: (p) => [...req(p, ["endpoint", "method"]), ...(typeof p.attempt === "number" ? [] : ["attempt must be a number"])],
  api_response: (p) => [...req(p, ["endpoint", "method"]), ...(typeof p.attempt === "number" ? [] : ["attempt must be a number"])],
  approval_requested: (p) => [...req(p, ["approvalId", "action", "target", "requestedBy"]), ...(nodeIds.has(String(p.requestedBy)) ? [] : ["requestedBy must be a node id"])],
  approval_answered: (p) => [...req(p, ["approvalId", "by"]), ...decision(p.decision)],
  verifier_check: (p) => req(p, ["verifierId", "checking"]),
  verifier_result: (p) => [...req(p, ["verifierId", "evidence"]), ...(["pass", "fail", "n/a"].includes(String(p.result)) ? [] : ["result must be pass|fail|n/a"])],
  release: (p) => [...(p.stage === "B" ? [] : ["stage must be B"]), ...req(p, ["summary"])],
  error: (p) => [...req(p, ["code", "message"]), ...(typeof p.recoverable === "boolean" ? [] : ["recoverable must be boolean"])],
};
function req(p: Record<string, unknown>, keys: string[]): string[] {
  return keys.filter((k) => !isStr(p[k])).map((k) => `missing/empty ${k}`);
}
function decision(d: unknown): string[] {
  return d === "approved" || d === "declined" ? [] : ["decision must be approved|declined"];
}

check("payloads: shape matches the event type", (fail) => {
  for (const e of events) {
    if (!e.payload) {
      fail(`${e.id} (${e.type}): payload missing`);
      continue;
    }
    for (const msg of shapes[e.type](e.payload as Record<string, unknown>, e)) fail(`${e.id} (${e.type}): ${msg}`);
  }
});

// ---------- flow rules ----------
check("thinking: all four steps present, in order read -> analyze -> inspect -> dissect", (fail) => {
  const steps = events.filter((e) => e.type === "thinking_step").map((e) => pay<"thinking_step">(e).step);
  const expected = [...THINKING_STEPS];
  if (steps.join(",") !== expected.join(",")) fail(`found [${steps.join(", ")}], expected [${expected.join(", ")}]`);
  for (const e of events.filter((x) => x.type === "thinking_step")) {
    if (e.from !== "brain-governing") fail(`${e.id}: thinking_step must come from brain-governing`);
    if (e.mode !== "THINKING") fail(`${e.id}: thinking_step outside THINKING`);
  }
});

check("options: exactly one options_presented with exactly 3 options", (fail) => {
  const op = events.filter((e) => e.type === "options_presented");
  if (op.length !== 1) fail(`found ${op.length} options_presented events`);
  for (const e of op) {
    const n = pay<"options_presented">(e).options?.length ?? 0;
    if (n !== 3) fail(`${e.id}: ${n} options`);
  }
  const ids = new Set(op.flatMap((e) => pay<"options_presented">(e).options.map((o) => o.id)));
  for (const e of events.filter((x) => x.type === "option_selected" || x.type === "restatement")) {
    const id = (e.payload as { optionId: string }).optionId;
    if (!ids.has(id)) fail(`${e.id}: optionId ${id} not among presented options`);
  }
});

check("acceptance: always from the user node", (fail) => {
  for (const e of events.filter((x) => x.type === "acceptance"))
    if (nodeById.get(e.from)?.kind !== "user") fail(`${e.id}: acceptance from "${e.from}"`);
});

check("acceptance: one declined, later one approved, with different revisions", (fail) => {
  const revisionOf = new Map<string, number>();
  for (const e of events.filter((x) => x.type === "restatement")) {
    const p = pay<"restatement">(e);
    revisionOf.set(p.restatementId, p.revision);
  }
  const acc = events.filter((x) => x.type === "acceptance");
  for (const e of acc) {
    const id = pay<"acceptance">(e).restatementId;
    if (!revisionOf.has(id)) fail(`${e.id}: restatementId ${id} has no restatement`);
  }
  const declinedIdx = acc.findIndex((e) => pay<"acceptance">(e).decision === "declined");
  if (declinedIdx < 0) return fail("no declined acceptance");
  const declined = acc[declinedIdx];
  const approved = acc.slice(declinedIdx + 1).find((e) => pay<"acceptance">(e).decision === "approved");
  if (!approved) return fail("no approved acceptance after the declined one");
  const r1 = revisionOf.get(pay<"acceptance">(declined).restatementId);
  const r2 = revisionOf.get(pay<"acceptance">(approved).restatementId);
  if (r1 === r2) fail(`declined and approved acceptances have the same revision (${r1})`);
  const iDec = events.indexOf(declined);
  const iApp = events.indexOf(approved);
  const between = events.slice(iDec + 1, iApp);
  if (!between.some((e) => e.type === "restatement")) fail("no revised restatement between decline and approval");
});

check("mode: values follow the rules (only mode_change changes mode)", (fail) => {
  let current: Mode = "THINKING"; // default mode before the first event
  let lastNonMode: ReplayEvent | undefined;
  for (const e of events) {
    if (e.type === "mode_change") {
      const p = pay<"mode_change">(e);
      if (p.from !== current) fail(`${e.id}: payload.from ${p.from} but current mode is ${current}`);
      if (e.mode !== p.to) fail(`${e.id}: event.mode ${e.mode} must equal payload.to ${p.to}`);
      const allowed =
        (p.from === "THINKING" && p.to === "ACCEPTED") ||
        (p.from === "ACCEPTED" && p.to === "RELEASED") ||
        p.to === "THINKING";
      if (!allowed) fail(`${e.id}: transition ${p.from} -> ${p.to} not allowed`);
      if (p.to === "THINKING") {
        const trigger =
          lastNonMode?.type === "query" ||
          (lastNonMode?.type === "acceptance" && pay<"acceptance">(lastNonMode).decision === "declined");
        if (!trigger) fail(`${e.id}: -> THINKING must follow a new query or a declined acceptance`);
      }
      if (p.to === "ACCEPTED") {
        const ok = lastNonMode?.type === "acceptance" && pay<"acceptance">(lastNonMode).decision === "approved";
        if (!ok) fail(`${e.id}: -> ACCEPTED must follow an approved acceptance`);
      }
      current = p.to;
    } else {
      if (e.mode !== current) fail(`${e.id} (${e.type}): mode ${e.mode} but current mode is ${current}`);
      lastNonMode = e;
    }
  }
  const modeChanges = events.filter((e) => e.type === "mode_change").map((e) => pay<"mode_change">(e).to);
  if (!modeChanges.includes("ACCEPTED")) fail("no mode_change to ACCEPTED");
  if (!modeChanges.includes("RELEASED")) fail("no mode_change to RELEASED");
  if (events[0]?.type !== "query") fail("first event must be the query");
});

check("thinking: while THINKING only the Governing brain is active and no write calls", (fail) => {
  for (const e of events.filter((x) => x.mode === "THINKING")) {
    for (const id of [e.from, e.to]) {
      const n = nodeById.get(id);
      if (n && (n.kind === "brain" || n.kind === "agent") && id !== "brain-governing")
        fail(`${e.id}: ${id} is active during THINKING`);
    }
    if (["tool_call", "connector_call", "api_request"].includes(e.type)) {
      const text = JSON.stringify(e.payload ?? {}).toLowerCase();
      if (!text.includes("read")) fail(`${e.id}: ${e.type} during THINKING is not marked read-only`);
    }
    if (["handoff", "approval_requested", "release"].includes(e.type)) fail(`${e.id}: ${e.type} during THINKING`);
  }
});

check("api: request attempt 1 -> error -> request attempt 2 -> response ok", (fail) => {
  const i1 = events.findIndex((e) => e.type === "api_request" && pay<"api_request">(e).attempt === 1);
  if (i1 < 0) return fail("no api_request with attempt 1");
  const first = events[i1];
  const endpoint = pay<"api_request">(first).endpoint;
  const rest = events.slice(i1 + 1);
  const iErr = rest.findIndex((e) => e.type === "error" && e.from === first.to);
  if (iErr < 0) return fail(`no error from ${first.to} after ${first.id}`);
  if (!pay<"error">(rest[iErr]).recoverable) fail(`${rest[iErr].id}: error must be recoverable`);
  const after = rest.slice(iErr + 1);
  const iReq2 = after.findIndex(
    (e) => e.type === "api_request" && pay<"api_request">(e).endpoint === endpoint && pay<"api_request">(e).attempt === 2,
  );
  if (iReq2 < 0) return fail(`no api_request attempt 2 to ${endpoint} after the error`);
  const resp = after
    .slice(iReq2 + 1)
    .find((e) => e.type === "api_response" && pay<"api_response">(e).endpoint === endpoint);
  if (!resp) return fail(`no api_response for ${endpoint} after attempt 2`);
  const rp = pay<"api_response">(resp);
  if (resp.status !== "ok") fail(`${resp.id}: api_response status ${resp.status}, expected ok`);
  if (rp.attempt !== 2) fail(`${resp.id}: api_response attempt ${rp.attempt}, expected 2`);
  if (rp.code !== undefined && (rp.code < 200 || rp.code > 299)) fail(`${resp.id}: code ${rp.code} is not 2xx`);
});

check("approvals: one declined, then re-requested and approved", (fail) => {
  const req = events.filter((e) => e.type === "approval_requested");
  const ans = events.filter((e) => e.type === "approval_answered");
  const reqIds = new Set(req.map((e) => pay<"approval_requested">(e).approvalId));
  for (const a of ans) {
    const id = pay<"approval_answered">(a).approvalId;
    if (!reqIds.has(id)) fail(`${a.id}: answers unknown approval ${id}`);
    const r = req.find((x) => pay<"approval_requested">(x).approvalId === id);
    if (r && events.indexOf(r) > events.indexOf(a)) fail(`${a.id}: answered before it was requested`);
  }
  for (const r of req) {
    if (!nodeIds.has(pay<"approval_requested">(r).target)) fail(`${r.id}: target is not a node id`);
    const id = pay<"approval_requested">(r).approvalId;
    if (!ans.some((a) => pay<"approval_answered">(a).approvalId === id)) fail(`${r.id}: approval ${id} never answered`);
  }
  const declined = ans.find((a) => pay<"approval_answered">(a).decision === "declined");
  if (!declined) return fail("no declined approval");
  const declinedReq = req.find((r) => pay<"approval_requested">(r).approvalId === pay<"approval_answered">(declined).approvalId);
  const by = declinedReq ? pay<"approval_requested">(declinedReq).requestedBy : undefined;
  const reReq = req.find((r) => events.indexOf(r) > events.indexOf(declined) && pay<"approval_requested">(r).requestedBy === by);
  if (!reReq) return fail(`no re-request by ${by} after ${declined.id}`);
  const approved = ans.find(
    (a) =>
      events.indexOf(a) > events.indexOf(reReq) &&
      pay<"approval_answered">(a).approvalId === pay<"approval_requested">(reReq).approvalId &&
      pay<"approval_answered">(a).decision === "approved",
  );
  if (!approved) fail(`re-request ${reReq.id} was not approved`);
});

check("verification: all three verifiers have a verifier_result before the RELEASED mode_change", (fail) => {
  const iRel = events.findIndex((e) => e.type === "mode_change" && pay<"mode_change">(e).to === "RELEASED");
  if (iRel < 0) return fail("no RELEASED mode_change");
  const verifiers = nodes.filter((n) => n.kind === "verifier").map((n) => n.id);
  if (verifiers.length !== 3) fail(`expected 3 verifier nodes, found ${verifiers.length}`);
  for (const v of verifiers) {
    const before = events.slice(0, iRel);
    if (!before.some((e) => e.type === "verifier_check" && pay<"verifier_check">(e).verifierId === v))
      fail(`${v}: no verifier_check before release`);
    if (!before.some((e) => e.type === "verifier_result" && pay<"verifier_result">(e).verifierId === v))
      fail(`${v}: no verifier_result before release`);
  }
  for (const e of events.filter((x) => x.type === "verifier_check" || x.type === "verifier_result")) {
    const id = (e.payload as { verifierId: string }).verifierId;
    if (nodeById.get(id)?.kind !== "verifier") fail(`${e.id}: verifierId ${id} is not a verifier node`);
  }
});

check("release: stage B handoff and release happen in RELEASED mode", (fail) => {
  const rel = events.filter((e) => e.type === "release");
  if (rel.length === 0) fail("no release event");
  for (const e of rel) if (e.mode !== "RELEASED") fail(`${e.id}: release in mode ${e.mode}`);
  const hB = events.filter((e) => e.type === "handoff" && pay<"handoff">(e).stage === "B");
  if (hB.length === 0) fail("no stage B handoff");
  for (const e of hB) if (e.mode !== "RELEASED") fail(`${e.id}: stage B handoff in mode ${e.mode}`);
  const hA = events.filter((e) => e.type === "handoff" && pay<"handoff">(e).stage === "A");
  if (hA.length === 0) fail("no stage A handoff");
});

// ---------- safety ----------
const SENSITIVE_KEY = /(token|secret|passw|pwd|api[_-]?key|apikey|credential|private[_-]?key|auth)/i;
function walk(value: unknown, path: string, visit: (path: string, key: string, v: unknown) => void, key = ""): void {
  visit(path, key, value);
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`, visit, String(i)));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, visit, k);
}

check("safety: no payload contains anything that looks like a key, token or password", (fail) => {
  for (const e of events) {
    walk(e.payload, `${e.id}.payload`, (path, key, v) => {
      if (key && SENSITIVE_KEY.test(key)) fail(`${path}: sensitive key name "${key}"`);
      if (typeof v === "string") {
        const hits = findSecrets(v);
        if (hits.length) fail(`${path}: looks like a secret (${hits.join(", ")})`);
        if (/\b(token|password|passwd|api[ _-]?key|secret)\s*[:=]/i.test(v)) fail(`${path}: secret-like assignment`);
      }
    });
  }
  for (const n of nodes) {
    const hits = findSecrets(JSON.stringify(n));
    if (hits.length) fail(`node ${n.id}: looks like a secret (${hits.join(", ")})`);
  }
});

check("safety: no real URLs, email addresses or phone numbers in mock data", (fail) => {
  const all = JSON.stringify({ nodes, events });
  const urls = all.match(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"]+/gi) ?? [];
  for (const u of urls) if (!u.startsWith("evidence://")) fail(`URL not allowed in mock data: ${u}`);
  const emails = all.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
  for (const m of emails) fail(`email address in mock data: ${m}`);
  const phones = all.match(/\+?\d[\d ()-]{8,}\d/g) ?? [];
  for (const p of phones) if (/\d{3}.*\d{3}.*\d{3}/.test(p) && !/^\d{1,3}(,\d{3})+$/.test(p)) fail(`phone-like number: ${p}`);
});

// ---------- check #22: the Gate at release ----------
check("gate: Gate is 6/6 at the RELEASED mode_change (same code as the UI)", (fail) => {
  const i = events.findIndex((e) => e.type === "mode_change" && pay<"mode_change">(e).to === "RELEASED");
  if (i < 0) return fail("no RELEASED mode_change");
  const g = computeGate(nodes, events, i);
  if (g.metCount !== 6) fail(`Gate is ${g.metCount}/6 at ${events[i].id}`);
  for (const c of g.categories) if (!c.met) fail(`${c.label} not met: ${c.detail}`);
});

// =====================================================================
// Scenario 2: "Record unreadable"
// =====================================================================
checks = unreadableChecks;
const ue = unreadable;
const isBrainish = (id: string) => ["brain", "agent"].includes(nodeById.get(id)?.kind ?? "");

check("basic: ids sequential (e001, e002, ...), t strictly increasing", (fail) => {
  ue.forEach((e, i) => {
    const expected = "e" + String(i + 1).padStart(3, "0");
    if (e.id !== expected) fail(`index ${i}: id ${e.id}, expected ${expected}`);
    if (i > 0 && !(e.t > ue[i - 1].t)) fail(`${e.id}: t=${e.t} not > ${ue[i - 1].t}`);
  });
  if (ue.length < 3 || ue.length > 8) fail(`expected about 4 events, found ${ue.length}`);
});
check("basic: from/to resolve to nodes.json", (fail) => {
  for (const e of ue) {
    if (!nodeIds.has(e.from)) fail(`${e.id}: from "${e.from}" not in nodes.json`);
    if (!nodeIds.has(e.to)) fail(`${e.id}: to "${e.to}" not in nodes.json`);
  }
});
check("basic: enum fields valid; summary <= 80, narrative <= 140; payload shapes", (fail) => {
  for (const e of ue) {
    if (!CHAPTERS.includes(e.chapter)) fail(`${e.id}: bad chapter ${e.chapter}`);
    if (!MODES.includes(e.mode)) fail(`${e.id}: bad mode ${e.mode}`);
    if (!STATUSES.includes(e.status)) fail(`${e.id}: bad status ${e.status}`);
    if (!e.summary || e.summary.length > 80) fail(`${e.id}: summary length ${e.summary?.length ?? 0}`);
    if (!e.narrative || e.narrative.length > 140) fail(`${e.id}: narrative length ${e.narrative?.length ?? 0}`);
    if (!e.payload) fail(`${e.id}: payload missing`);
    else if (EVENT_TYPES.includes(e.type)) for (const msg of shapes[e.type](e.payload as Record<string, unknown>, e)) fail(`${e.id}: ${msg}`);
  }
});
check("only existing event types are used", (fail) => {
  for (const e of ue) if (!EVENT_TYPES.includes(e.type)) fail(`${e.id}: unknown type ${e.type}`);
});
check("mode never leaves THINKING", (fail) => {
  for (const e of ue) {
    if (e.mode !== "THINKING") fail(`${e.id}: mode ${e.mode}`);
    if (e.type === "mode_change" && pay<"mode_change">(e).to !== "THINKING") fail(`${e.id}: mode_change to ${pay<"mode_change">(e).to}`);
  }
});
check("no handoff", (fail) => {
  for (const e of ue) if (e.type === "handoff") fail(`${e.id}: handoff`);
});
check("no acceptance", (fail) => {
  for (const e of ue) if (e.type === "acceptance") fail(`${e.id}: acceptance`);
});
check("all 6 Gate categories not met at every point (same code as the UI)", (fail) => {
  for (let i = 0; i < ue.length; i++) {
    const g = computeGate(nodes, ue, i);
    for (const c of g.categories) if (c.met) fail(`${ue[i].id}: ${c.label} is met`);
    if (!g.hold) fail(`${ue[i].id}: HOLD is off`);
  }
});
check('the only brain output is the agent_message "Memory fails."', (fail) => {
  // brain output = any event sent by a brain/agent other than its own thinking steps
  const outputs = ue.filter((e) => isBrainish(e.from) && e.type !== "thinking_step");
  if (outputs.length !== 1) fail(`found ${outputs.length} brain outputs: ${outputs.map((e) => `${e.id} ${e.type}`).join(", ")}`);
  const o = outputs[0];
  if (o && (o.type !== "agent_message" || (o.payload as { text?: string })?.text !== "Memory fails."))
    fail(`${o.id}: expected agent_message "Memory fails.", found ${o.type} ${JSON.stringify(o.payload)}`);
  for (const e of ue) if (isBrainish(e.from) && e.from !== "brain-governing") fail(`${e.id}: ${e.from} is active`);
});
check("the read step has status fail", (fail) => {
  const reads = ue.filter((e) => e.type === "thinking_step" && pay<"thinking_step">(e).step === "read");
  if (reads.length === 0) fail("no read step");
  for (const r of reads) if (r.status !== "fail") fail(`${r.id}: status ${r.status}`);
});
check("no event crosses layers (nothing crosses the Gate)", (fail) => {
  for (const e of ue) if (crossesGate(e, nodeById)) fail(`${e.id}: ${e.from} -> ${e.to} crosses the Gate`);
});
check("safety: no secret-like content, URLs, emails or phone numbers", (fail) => {
  const all = JSON.stringify(ue);
  const hits = findSecrets(all);
  if (hits.length) fail(`looks like a secret (${hits.join(", ")})`);
  if (/\b[a-z][a-z0-9+.-]*:\/\/[^\s"]+/i.test(all)) fail("URL in data");
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(all)) fail("email address in data");
});

// ---------- report ----------
const line = "-".repeat(72);
console.log(line);
console.log("validate:data  [1/2] MAIN SCENARIO (mock replay)  src/data/nodes.json + src/data/scenario.json");
console.log(line);
console.log(`nodes: ${nodes.length}   events: ${events.length}   duration: ${(events.at(-1)?.t ?? 0) / 1000}s`);
console.log("");
console.log("Count per event type:");
for (const t of EVENT_TYPES) console.log(`  ${t.padEnd(20)} ${String(counts.get(t) ?? 0).padStart(3)}`);
console.log("");
console.log("Count per chapter:");
for (const c of CHAPTERS) console.log(`  ${c.padEnd(20)} ${String(events.filter((e) => e.chapter === c).length).padStart(3)}`);
console.log("");
console.log("");
const g22 = computeGate(nodes, events, events.findIndex((e) => e.type === "mode_change" && pay<"mode_change">(e).to === "RELEASED"));
console.log("Gate at the RELEASED mode_change (mock replay):");
for (const c of g22.categories) console.log(`  ${c.met ? "met    " : "NOT met"} ${c.label.padEnd(20)} ${c.detail}`);
console.log("");
function printChecks(list: Check[]) {
  list.forEach((c, i) => {
    console.log(`  #${String(i + 1).padStart(2)} [${c.ok ? "ok  " : "FAIL"}] ${c.name}`);
    for (const d of c.details) console.log(`             - ${d}`);
  });
  const failed = list.filter((c) => !c.ok).length;
  console.log(line);
  console.log(`${list.length - failed}/${list.length} checks ok, ${failed} failed`);
  return failed;
}
console.log("Checks:");
const mainFailed = printChecks(mainChecks);

console.log("");
console.log(line);
console.log('validate:data  [2/2] "RECORD UNREADABLE" SCENARIO (mock replay)  src/data/scenario-record-unreadable.json');
console.log(line);
console.log(`events: ${ue.length}`);
for (const e of ue) console.log(`  ${e.id} ${e.type.padEnd(14)} ${e.from} -> ${e.to}  [${e.mode}, ${e.status}]  ${e.summary}`);
console.log("");
const gU = computeGate(nodes, ue, ue.length - 1);
console.log(`Gate at the last event: ${gU.metCount}/6 met, HOLD: ${gU.hold ? "on (No build crosses)" : "off"}`);
console.log("");
console.log("Checks:");
const unreadableFailed = printChecks(unreadableChecks);

console.log("");
console.log(`SUMMARY  main: ${mainChecks.length - mainFailed}/${mainChecks.length} ok   record-unreadable: ${unreadableChecks.length - unreadableFailed}/${unreadableChecks.length} ok`);
process.exit(mainFailed + unreadableFailed > 0 ? 1 : 0);
