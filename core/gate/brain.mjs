// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: the Brain. Agents propose; the Brain decides, calls and logs.
// Every request goes through the Gate first. Every decision (PASS, HOLD or
// BLOCKED) is written to the trace. The action runs only on PASS, and its
// output carries the Wrapper ID.
import { evaluateGate, BRAIN } from './gate.mjs';
import { Trace } from './trace.mjs';
import { WRAPPER_ID } from './wrapper.mjs';

export class Brain {
  constructor({ keeper, trace = new Trace() } = {}) {
    if (!keeper) throw new Error('A Brain needs a named Keeper.');
    this.keeper = keeper;
    this.trace = trace;
  }

  /**
   * An agent's proposal. The agent never calls the tool itself: the Brain
   * takes the proposal and calls through the Gate as caller "brain".
   */
  async propose(proposal) {
    return this.call({ ...proposal, caller: BRAIN });
  }

  /** Gate Before Action. */
  async call(request) {
    const decision = evaluateGate(request, { keeper: this.keeper, trace: this.trace });
    const base = {
      action: request?.action?.name ?? null,
      caller: request?.caller ?? null,
      attemptedWrapperId: request?.wrapperId ?? null,
      proofRefs: Array.isArray(request?.proof) ? request.proof.map((p) => p?.ref ?? null) : [],
    };

    if (decision.status !== 'PASS') {
      const entry = this.trace.append({ ...base, status: decision.status, reasons: decision.reasons });
      return { wrapperId: WRAPPER_ID, status: decision.status, reasons: decision.reasons, output: null, traceHash: entry.hash };
    }

    let output;
    try {
      output = await request.action.run();
    } catch (err) {
      const reasons = [`HOLD: action failed: ${err?.message ?? String(err)}`];
      const entry = this.trace.append({ ...base, status: 'HOLD', reasons });
      return { wrapperId: WRAPPER_ID, status: 'HOLD', reasons, output: null, traceHash: entry.hash };
    }
    const entry = this.trace.append({ ...base, status: 'PASS', reasons: [], output });
    return { wrapperId: WRAPPER_ID, status: 'PASS', reasons: [], output, traceHash: entry.hash };
  }
}
