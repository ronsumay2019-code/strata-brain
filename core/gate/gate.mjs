// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: Gate Before Action.
// Every action needs a Wrapper ID, acceptance, proof and a log, or it holds.
// Statuses: PASS (action may run), HOLD (something is missing), BLOCKED
// (the request breaks a hard rule). The worst finding wins.
import { isExactWrapperId, WRAPPER_ID } from './wrapper.mjs';
import { checkProof } from './proof.mjs';
import { Trace } from './trace.mjs';

export const ACCEPTANCE_PHRASE = 'ACCEPTANCE MADE';
export const BRAIN = 'brain';
const RANK = { PASS: 0, HOLD: 1, BLOCKED: 2 };

/**
 * Decide on one request. Pure: it never runs the action.
 * request = { wrapperId, caller, action: { name, run }, acceptance: { phrase, by }, proof: [...] }
 * context = { keeper, trace }
 */
export function evaluateGate(request, context = {}) {
  const findings = [];
  const add = (status, reason) => findings.push({ status, reason });
  const r = request && typeof request === 'object' ? request : {};

  // 1. No Wrapper, No Output. Exact match only.
  if (r.wrapperId === undefined || r.wrapperId === null || r.wrapperId === '') {
    add('BLOCKED', 'No Wrapper, No Output: no Wrapper ID on the request.');
  } else if (!isExactWrapperId(r.wrapperId)) {
    add('BLOCKED', `No Wrapper, No Output: Wrapper ID ${JSON.stringify(r.wrapperId)} is not exactly ${JSON.stringify(WRAPPER_ID)}.`);
  }

  // 2. Brain calling, not tool calling. Only the Brain may ask the Gate to act.
  if (r.caller !== BRAIN) {
    add('BLOCKED', `Brain calling, not tool calling: caller ${JSON.stringify(r.caller ?? null)} is not the Brain.`);
  }

  // 3. There must be a named action to gate.
  if (!r.action || typeof r.action.name !== 'string' || typeof r.action.run !== 'function') {
    add('HOLD', 'No action: the request names no runnable action.');
  }

  // 4. Acceptance: the Keeper's exact phrase. Loose phrases do not count.
  const acc = r.acceptance;
  if (!acc || acc.phrase !== ACCEPTANCE_PHRASE) {
    add('HOLD', `No acceptance: the exact phrase ${JSON.stringify(ACCEPTANCE_PHRASE)} is missing.`);
  } else if (!context.keeper || acc.by !== context.keeper) {
    add('HOLD', 'No acceptance: the phrase did not come from the Keeper.');
  }

  // 5. Proof. Missing proof = HOLD, not PASS.
  for (const reason of checkProof(r.proof)) add('HOLD', reason);

  // 6. Log. No trace to write to means no record, so it holds.
  if (!(context.trace instanceof Trace)) {
    add('HOLD', 'No log: there is no trace to record this action.');
  }

  const status = findings.reduce((worst, f) => (RANK[f.status] > RANK[worst] ? f.status : worst), 'PASS');
  return { wrapperId: WRAPPER_ID, status, reasons: findings.map((f) => `${f.status}: ${f.reason}`) };
}
