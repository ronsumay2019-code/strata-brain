// The Gate: the only crossing point between Layer 1 (Outside Gate) and Layer 2 (Control Room).
// Shared by the UI (Gate bar, edge drawing) and by scripts/validate-data.ts (checks), so both
// compute exactly the same thing. Everything here is derived from replayed (mock) events.

import type { Node, ReplayEvent } from "../types/events";

export type GateKey = "restate" | "approved" | "command" | "tests" | "document" | "commit";

export interface GateCategory {
  key: GateKey;
  label: string;
  met: boolean;
  /** Short status text shown on the Gate bar (always ends with "Mock replay."). */
  detail: string;
  /** Event that made the category met (or the latest relevant event). */
  eventId?: string;
}

export interface GateState {
  categories: GateCategory[];
  metCount: number;
  /** To enter Building = Restate + Human Approved. */
  buildOpen: boolean;
  /** To release = all 6 categories. */
  releaseOpen: boolean;
  /** HOLD = "No build crosses" (Building not entered). */
  hold: boolean;
}

export const GATE_FORMULA = "Gate = Restate + Human Approved + Command Ran + Test 10/10 + Document Exists NOW + PR/Commit";
export const HOLD_TEXT = "No build crosses";

/**
 * Category -> verifier mapping, by the verifier_check `checking` text.
 * A verifier_result confirms a category when it passes and the latest verifier_check of the
 * same verifier before it has exactly this checking text.
 */
export const VERIFIER_MAPPING: Record<"tests" | "document", string> = {
  tests: "All tests that ran passed",
  document: "Each PDF renders and follows the template",
};

const MOCK = "Mock replay.";

type P = Record<string, unknown>;
const pay = (e: ReplayEvent) => (e.payload ?? {}) as P;

/** Gate state after events[0..cursor] (inclusive). */
export function computeGate(nodes: Node[], events: ReplayEvent[], cursor: number): GateState {
  const kind = new Map(nodes.map((n) => [n.id, n.kind]));
  const upto = events.slice(0, Math.max(0, Math.min(cursor, events.length - 1)) + 1);
  const seen = cursor >= 0 ? upto : [];

  // Restate + Human Approved: the user's approved acceptance of an existing restatement.
  const restatements = new Map<string, { revision: number; eventId: string }>();
  let approval: { restatementId: string; eventId: string } | undefined;
  let lastRestatement: { id: string; revision: number } | undefined;
  for (const e of seen) {
    if (e.type === "restatement") {
      const p = pay(e);
      restatements.set(String(p.restatementId), { revision: Number(p.revision), eventId: e.id });
      lastRestatement = { id: String(p.restatementId), revision: Number(p.revision) };
    }
    if (!approval && e.type === "acceptance" && kind.get(e.from) === "user" && pay(e).decision === "approved") {
      const id = String(pay(e).restatementId);
      if (restatements.has(id)) approval = { restatementId: id, eventId: e.id };
    }
  }
  const approvedR = approval ? restatements.get(approval.restatementId) : undefined;
  const restate: GateCategory = approvedR
    ? { key: "restate", label: "Restate", met: true, detail: `${approval!.restatementId} rev ${approvedR.revision}, approved by user. ${MOCK}`, eventId: approvedR.eventId }
    : {
        key: "restate",
        label: "Restate",
        met: false,
        detail: lastRestatement ? `${lastRestatement.id} rev ${lastRestatement.revision}, not approved. ${MOCK}` : `No restatement yet. ${MOCK}`,
      };
  const approved: GateCategory = approval
    ? { key: "approved", label: "Human Approved", met: true, detail: `Approved by user (${approval.eventId}). ${MOCK}`, eventId: approval.eventId }
    : { key: "approved", label: "Human Approved", met: false, detail: `No human approval yet. ${MOCK}` };

  // Command Ran: a Bash command whose own output reports exit 0.
  const cmd = seen.find(
    (e) => e.type === "tool_result" && e.status === "ok" && /bash/i.test(String(pay(e).tool)) && /\bexit 0\b/.test(String(pay(e).output ?? "")),
  );
  const command: GateCategory = cmd
    ? { key: "command", label: "Command Ran", met: true, detail: `"exit 0" from the command's output (${cmd.id}). ${MOCK}`, eventId: cmd.id }
    : { key: "command", label: "Command Ran", met: false, detail: `No command result yet. ${MOCK}` };

  // Verifier confirmations by checking text.
  const confirmed = (checking: string) => {
    const lastCheck = new Map<string, string>();
    for (const e of seen) {
      const p = pay(e);
      if (e.type === "verifier_check") lastCheck.set(String(p.verifierId), String(p.checking));
      if (e.type === "verifier_result" && p.result === "pass" && lastCheck.get(String(p.verifierId)) === checking)
        return { verifierId: String(p.verifierId), eventId: e.id };
    }
    return undefined;
  };

  // Test 10/10 = every test that ran passed (100%), confirmed by a verifier.
  let testRun: { passed: number; failed: number; eventId: string } | undefined;
  for (const e of seen) {
    if (e.type !== "tool_result") continue;
    const m = /(\d+)\s+passed,\s+(\d+)\s+failed/.exec(String(pay(e).output ?? ""));
    if (m) testRun = { passed: Number(m[1]), failed: Number(m[2]), eventId: e.id };
  }
  const testConfirm = confirmed(VERIFIER_MAPPING.tests);
  const prefix = "Test 10/10 (all passed):";
  let tests: GateCategory;
  if (!testRun) tests = { key: "tests", label: "Test 10/10", met: false, detail: `${prefix} not run yet. ${MOCK}` };
  else {
    const ran = testRun.passed + testRun.failed;
    const allPassed = ran > 0 && testRun.failed === 0;
    if (allPassed && testConfirm)
      tests = {
        key: "tests",
        label: "Test 10/10",
        met: true,
        detail: `${prefix} ${testRun.passed}/${ran}, verifier-confirmed (${testConfirm.verifierId}). ${MOCK}`,
        eventId: testConfirm.eventId,
      };
    else
      tests = {
        key: "tests",
        label: "Test 10/10",
        met: false,
        detail: `${prefix} ${testRun.passed}/${ran} builder-reported, ${allPassed ? "awaiting verifier" : "not all passed"}. ${MOCK}`,
        eventId: testRun.eventId,
      };
  }

  // Document Exists NOW: only a verifier_result confirms it; the builder's own event never does.
  const docConfirm = confirmed(VERIFIER_MAPPING.document);
  const builderDoc = seen.find((e) => e.type === "tool_result" && /file/i.test(String(pay(e).tool)) && /written/i.test(String(pay(e).output ?? "")));
  const document: GateCategory = docConfirm
    ? { key: "document", label: "Document Exists NOW", met: true, detail: `Verifier-confirmed (${docConfirm.verifierId}). ${MOCK}`, eventId: docConfirm.eventId }
    : {
        key: "document",
        label: "Document Exists NOW",
        met: false,
        detail: builderDoc ? `Builder-reported (${builderDoc.id}), awaiting verifier. ${MOCK}` : `No document yet. ${MOCK}`,
        eventId: builderDoc?.id,
      };

  // PR/Commit: a GitHub commit / PR event that succeeded.
  const pr = seen.find(
    (e) =>
      (e.type === "connector_call" || e.type === "connector_result") &&
      e.status === "ok" &&
      /github/i.test(String(pay(e).connector)) &&
      /(commit|pull request|\bPR\b)/i.test(String(pay(e).action)),
  );
  const commit: GateCategory = pr
    ? { key: "commit", label: "PR/Commit", met: true, detail: `${String(pay(pr).result ?? "recorded")} (${pr.id}). ${MOCK}`, eventId: pr.id }
    : { key: "commit", label: "PR/Commit", met: false, detail: `No commit or PR recorded. ${MOCK}` };

  const categories = [restate, approved, command, tests, document, commit];
  const metCount = categories.filter((c) => c.met).length;
  const buildOpen = restate.met && approved.met;
  return { categories, metCount, buildOpen, releaseOpen: metCount === categories.length, hold: !buildOpen };
}

export type CrossingTraffic = "thinking" | "build" | "release";

/** True when an event goes between Layer 1 (gate) and Layer 2 (control room). */
export function crossesGate(e: ReplayEvent, byId: Map<string, Node>): boolean {
  const a = byId.get(e.from)?.layer;
  const b = byId.get(e.to)?.layer;
  return !!a && !!b && a !== b;
}

/**
 * Which side of the Gate a crossing event belongs to:
 *  - release: the RELEASED mode change and the Stage B handoff
 *  - thinking: anything that crosses while the mode is THINKING (query in, options/restatement out)
 *  - build: everything else (handoff A, build messages, approvals, verifier checks, results)
 */
export function crossingTraffic(e: ReplayEvent): CrossingTraffic {
  const p = pay(e);
  if ((e.type === "mode_change" && p.to === "RELEASED") || (e.type === "handoff" && p.stage === "B") || e.type === "release") return "release";
  if (e.mode === "THINKING") return "thinking";
  return "build";
}

/** Whether a crossing event is blocked by the Gate at its own position in the replay. */
export function crossingBlocked(traffic: CrossingTraffic, gate: GateState): boolean {
  if (traffic === "thinking") return false;
  if (traffic === "build") return !gate.buildOpen;
  return !gate.releaseOpen;
}
