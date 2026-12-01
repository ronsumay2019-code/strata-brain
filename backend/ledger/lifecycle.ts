/**
 * StrataBackend: the Draft v0.1 seven-step lifecycle, recorded in one ActivityLedger.
 *
 *  1. Query registration       registerQuery          (SB-001, verbatim, never modified)
 *  2. Acceptance contract      createAcceptance       (SB-002, SB-003: missing specs = HOLD)
 *                              approveAcceptance      (only the approval authority, only an explicit phrase)
 *  3. Execution authorization  authorizeExecution     (SB-004: approved version + environment permission -> Run ID)
 *  4. One Full Run             startRun / modelCall / toolCall / backendOp / error / retry / interrupt / completeRun
 *  5. Finished Product         recordProduct          (SB-005: artifact ID, version, location, integrity)
 *  6. Testing                  recordTest             (SB-006 Repro, SB-007 Provenance)
 *  7. Acceptance decision      decide                 (SB-010: PASS / HOLD / FAIL with evidence)
 *
 * State is always read back from this environment's ledger, never from memory and never
 * from the other environment. That is why a Dev/Test PASS cannot be inherited (SB-009).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson, sha256 } from './canonical.js';
import type { ActivityLedger } from './ledger.js';
import type { AcceptanceSpec, Decision, EnvironmentId, EventResult, LedgerEvent, TestRecord } from './types.js';

/** The only approval phrase that counts. Clarification, follow-up or "ok" is not acceptance. */
export const ACCEPTANCE_PHRASE = 'ACCEPTANCE MADE';

const ENV_TAG: Record<EnvironmentId, string> = { 'dev-test': 'DEV', 'production-live': 'PROD' };
const SPEC_FIELDS: (keyof AcceptanceSpec)[] = [
  'version', 'functionalSpecs', 'nonfunctionalSpecs', 'deliverable', 'testMethod', 'expectedOutcomes', 'approvalAuthority',
];

export interface BackendOptions {
  /** Actors allowed to start a run in this environment. */
  runPermissions: string[];
}

export interface ProductInput {
  artifactId: string;
  version: string;
  /** Repo-relative location of the product, e.g. backend/ledger */
  location: string;
  /** sha256 of every product file, computed where the files are (see productManifest). */
  manifest: ProductManifest;
}

export interface ProductManifest {
  files: { path: string; sha256: string }[];
  sha256: string;
}

export interface RunExtra {
  beforeRef?: string | null;
  afterRef?: string | null;
  evidenceRef?: string | null;
  detail?: Record<string, unknown>;
}

export interface PromotionTicket {
  sourceEnvironment: EnvironmentId;
  sourceQueryId: string;
  sourceRunId: string;
  sourceDecisionEventId: string;
  sourceLedgerHead: string;
}

export function productManifest(rootDir: string, files: string[]): ProductManifest {
  const entries = [...files].sort().map((path) => ({ path, sha256: sha256(readFileSync(join(rootDir, path))) }));
  return { files: entries, sha256: sha256(canonicalJson(entries)) };
}

export class StrataBackend {
  readonly env: EnvironmentId;

  constructor(readonly ledger: ActivityLedger, private readonly options: BackendOptions) {
    this.env = ledger.environmentId;
  }

  private id(prefix: string): string {
    return `${prefix}-${ENV_TAG[this.env]}-${randomUUID().slice(0, 8)}`;
  }

  private events(): Promise<LedgerEvent[]> {
    return this.ledger.readAll();
  }

  // 1. Query registration --------------------------------------------------

  async registerQuery(text: string, requesterId: string, detail: Record<string, unknown> = {}): Promise<string> {
    if (!text || !text.trim()) throw new Error('A query must have text');
    const queryId = this.id('Q');
    const textSha256 = sha256(text);
    await this.ledger.append({
      queryId, actorId: requesterId, action: 'query.registered', resourceId: queryId,
      afterRef: `sha256:${textSha256}`, result: 'success',
      detail: { ...detail, text, textSha256, requesterId },
    });
    return queryId;
  }

  async queryText(queryId: string): Promise<string> {
    const e = (await this.events()).find((x) => x.action === 'query.registered' && x.queryId === queryId);
    if (!e) throw new Error(`Query ${queryId} is not registered in ${this.env}`);
    return e.detail.text as string;
  }

  // 2. Acceptance contract ---------------------------------------------------

  async createAcceptance(queryId: string, spec: Partial<AcceptanceSpec>, actorId: string):
    Promise<{ status: 'HOLD' | 'PENDING_APPROVAL'; acceptanceId: string; missing: string[] }> {
    await this.queryText(queryId); // must exist in this environment
    const missing = SPEC_FIELDS.filter((f) => {
      const v = spec[f];
      return v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.length === 0);
    });
    const acceptanceId = `${this.id('A')}-v${spec.version ?? '0'}`;
    if (missing.length > 0) {
      await this.ledger.append({
        queryId, acceptanceId, actorId, action: 'acceptance.hold', resourceId: acceptanceId,
        result: 'denied', detail: { status: 'HOLD', missing, spec },
      });
      return { status: 'HOLD', acceptanceId, missing };
    }
    await this.ledger.append({
      queryId, acceptanceId, actorId, action: 'acceptance.created', resourceId: acceptanceId,
      afterRef: `sha256:${sha256(canonicalJson(spec))}`, result: 'success',
      detail: { status: 'PENDING_APPROVAL', spec },
    });
    return { status: 'PENDING_APPROVAL', acceptanceId, missing: [] };
  }

  private async acceptance(acceptanceId: string): Promise<{ event: LedgerEvent; spec: AcceptanceSpec } | null> {
    const e = (await this.events()).find((x) => x.action === 'acceptance.created' && x.acceptanceId === acceptanceId);
    return e ? { event: e, spec: e.detail.spec as AcceptanceSpec } : null;
  }

  async approveAcceptance(acceptanceId: string, approverId: string, phrase: string, evidenceRef: string): Promise<boolean> {
    const found = await this.acceptance(acceptanceId);
    const queryId = found?.event.queryId ?? (await this.events()).find((x) => x.acceptanceId === acceptanceId)?.queryId;
    if (!queryId) throw new Error(`Acceptance ${acceptanceId} is not in ${this.env}`);
    const reasons: string[] = [];
    if (!found) reasons.push('acceptance is on HOLD or not created');
    if (found && approverId !== found.spec.approvalAuthority) reasons.push(`approver ${approverId} is not the approval authority`);
    if (phrase.trim().toUpperCase() !== ACCEPTANCE_PHRASE) reasons.push(`"${phrase}" is not the acceptance phrase`);
    const ok = reasons.length === 0;
    await this.ledger.append({
      queryId, acceptanceId, actorId: approverId,
      action: ok ? 'acceptance.approved' : 'acceptance.approval.rejected',
      resourceId: acceptanceId, result: ok ? 'success' : 'denied', evidenceRef,
      detail: ok ? { phrase, version: found!.spec.version } : { phrase, reasons },
    });
    return ok;
  }

  // 3. Execution authorization -----------------------------------------------

  async authorizeExecution(acceptanceId: string, actorId: string, version: string):
    Promise<{ authorized: true; runId: string } | { authorized: false; reasons: string[] }> {
    const found = await this.acceptance(acceptanceId);
    const any = (await this.events()).find((x) => x.acceptanceId === acceptanceId);
    const queryId = any?.queryId ?? 'UNKNOWN';
    const reasons: string[] = [];
    if (!any) reasons.push(`acceptance ${acceptanceId} does not exist in ${this.env}`);
    const approved = (await this.events()).some((x) => x.action === 'acceptance.approved' && x.acceptanceId === acceptanceId);
    if (any && !approved) reasons.push(`acceptance ${acceptanceId} is not approved in ${this.env}`);
    if (found && found.spec.version !== version) reasons.push(`version ${version} is not the approved version ${found.spec.version}`);
    if (!this.options.runPermissions.includes(actorId)) reasons.push(`${actorId} has no run permission in ${this.env}`);

    if (reasons.length > 0) {
      await this.ledger.append({
        queryId, acceptanceId, actorId, action: 'run.denied', resourceId: acceptanceId,
        result: 'denied', detail: { reasons, requestedVersion: version },
      });
      return { authorized: false, reasons };
    }
    const runId = this.id('R');
    await this.ledger.append({
      queryId, acceptanceId, runId, actorId, action: 'run.authorized', resourceId: runId,
      result: 'success', detail: { version, environment: this.env },
    });
    return { authorized: true, runId };
  }

  // 4. One Full Run -----------------------------------------------------------

  private async runContext(runId: string): Promise<{ queryId: string; acceptanceId: string }> {
    const events = (await this.events());
    const auth = events.find((x) => x.action === 'run.authorized' && x.runId === runId);
    if (!auth) throw new Error(`Run ${runId} is not authorized in ${this.env}`);
    if (events.some((x) => x.runId === runId && x.action === 'run.completed')) throw new Error(`Run ${runId} is already completed`);
    return { queryId: auth.queryId, acceptanceId: auth.acceptanceId! };
  }

  private async runEvent(runId: string, actorId: string, action: LedgerEvent['action'], resourceId: string, result: EventResult,
    extra: RunExtra = {}): Promise<LedgerEvent> {
    const ctx = await this.runContext(runId);
    return await this.ledger.append({ ...ctx, runId, actorId, action, resourceId, result, ...extra });
  }

  startRun(runId: string, actorId: string): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'run.started', runId, 'success');
  }
  modelCall(runId: string, actorId: string, model: string, result: EventResult, extra: RunExtra = {}): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'model.call', model, result, extra);
  }
  toolCall(runId: string, actorId: string, tool: string, result: EventResult, extra: RunExtra = {}): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'tool.call', tool, result, extra);
  }
  backendOp(runId: string, actorId: string, resource: string, result: EventResult, extra: RunExtra = {}): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'backend.op', resource, result, extra);
  }
  error(runId: string, actorId: string, resource: string, message: string): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'run.error', resource, 'failure', { detail: { message } });
  }
  retry(runId: string, actorId: string, resource: string, attempt: number): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'run.retry', resource, 'success', { detail: { attempt } });
  }
  interrupt(runId: string, actorId: string, reason: string): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'run.interrupted', runId, 'interrupted', { detail: { reason } });
  }
  completeRun(runId: string, actorId: string): Promise<LedgerEvent> {
    return this.runEvent(runId, actorId, 'run.completed', runId, 'success');
  }

  // 5. Finished Product ---------------------------------------------------------

  async recordProduct(runId: string, actorId: string, product: ProductInput): Promise<LedgerEvent> {
    const events = (await this.events());
    const auth = events.find((x) => x.action === 'run.authorized' && x.runId === runId);
    if (!auth) throw new Error(`Run ${runId} is not authorized in ${this.env}`);
    if (!events.some((x) => x.runId === runId && x.action === 'run.completed')) throw new Error('Record the product after the run completes');
    const manifest = product.manifest;
    if (manifest.sha256 !== sha256(canonicalJson(manifest.files))) throw new Error('Product manifest hash does not match its file list');
    return await this.ledger.append({
      queryId: auth.queryId, acceptanceId: auth.acceptanceId, runId, actorId, action: 'product.recorded',
      resourceId: product.artifactId, afterRef: `sha256:${manifest.sha256}`, result: 'success',
      evidenceRef: `manifest:${product.location}`,
      detail: { artifactId: product.artifactId, version: product.version, location: product.location, manifest },
    });
  }

  // 6. Testing -------------------------------------------------------------------

  async recordTest(runId: string, actorId: string, kind: 'repro' | 'provenance', test: TestRecord): Promise<LedgerEvent> {
    const auth = (await this.events()).find((x) => x.action === 'run.authorized' && x.runId === runId);
    if (!auth) throw new Error(`Run ${runId} is not authorized in ${this.env}`);
    return await this.ledger.append({
      queryId: auth.queryId, acceptanceId: auth.acceptanceId, runId, actorId,
      action: kind === 'repro' ? 'test.repro' : 'test.provenance', resourceId: `${kind}:${runId}`,
      result: test.passed ? 'success' : 'failure', evidenceRef: test.evidenceRef,
      detail: { conditions: test.conditions, expected: test.expected, actual: test.actual, passed: test.passed },
    });
  }

  // 7. Acceptance decision -------------------------------------------------------

  /**
   * Decide from this ledger's evidence only. Missing evidence = HOLD, failed evidence = FAIL.
   * With runId null (execution never authorized) the decision is HOLD.
   */
  async decide(target: { queryId: string; acceptanceId: string | null; runId: string | null }, actorId: string):
    Promise<{ decision: Decision; reasons: string[]; event: LedgerEvent }> {
    const events = (await this.events());
    const reasons: string[] = [];
    let failed = false;
    const verify = await this.ledger.verify();
    if (verify.status !== 'PASS') { failed = true; reasons.push(`ledger integrity FAIL: ${verify.errors[0]}`); }

    if (!target.runId) {
      reasons.push(`no authorized run in ${this.env}`);
      const denied = events.filter((x) => x.queryId === target.queryId && x.action === 'run.denied');
      for (const d of denied) reasons.push(...((d.detail.reasons as string[]) ?? []));
    } else {
      const run = events.filter((x) => x.runId === target.runId);
      const has = (a: LedgerEvent['action']) => run.some((x) => x.action === a);
      if (!has('run.authorized')) reasons.push(`run ${target.runId} not authorized in ${this.env}`);
      if (!has('run.completed')) reasons.push('run not completed');
      if (has('run.interrupted') && !has('run.completed')) reasons.push('run interrupted');
      if (!has('product.recorded')) reasons.push('no finished product recorded');
      for (const kind of ['test.repro', 'test.provenance'] as const) {
        const latest = run.filter((x) => x.action === kind).at(-1);
        if (!latest) reasons.push(`${kind} evidence missing`);
        else if (latest.result !== 'success') { failed = true; reasons.push(`${kind} failed`); }
      }
      const toolFailures = run.filter((x) => x.action === 'tool.call' && x.result === 'failure');
      if (toolFailures.length > 0) { failed = true; reasons.push(`${toolFailures.length} tool call(s) failed`); }
    }

    const decision: Decision = failed ? 'FAIL' : reasons.length > 0 ? 'HOLD' : 'PASS';
    if (decision === 'PASS') reasons.push('all evidence present and passing in this environment');
    const event = await this.ledger.append({
      queryId: target.queryId, acceptanceId: target.acceptanceId, runId: target.runId, actorId,
      action: 'decision.recorded', resourceId: target.runId ?? target.acceptanceId ?? target.queryId,
      result: decision === 'PASS' ? 'success' : decision === 'FAIL' ? 'failure' : 'denied',
      evidenceRef: `ledger-head:${this.ledger.headHash}`,
      detail: { decision, reasons, ledgerVerify: { status: verify.status, eventCount: verify.eventCount } },
    });
    return { decision, reasons, event };
  }

  // Promotion and correction -----------------------------------------------------

  /** Dev/Test side: only a PASS can be put forward, and it only opens a new Production lifecycle. */
  async requestPromotion(runId: string, actorId: string): Promise<PromotionTicket> {
    const events = (await this.events());
    const decision = events.filter((x) => x.runId === runId && x.action === 'decision.recorded').at(-1);
    if (!decision || decision.detail.decision !== 'PASS') throw new Error('Only a run with a PASS decision can be promoted');
    const ticket: PromotionTicket = {
      sourceEnvironment: this.env, sourceQueryId: decision.queryId, sourceRunId: runId,
      sourceDecisionEventId: decision.eventId, sourceLedgerHead: this.ledger.headHash,
    };
    await this.ledger.append({
      queryId: decision.queryId, acceptanceId: decision.acceptanceId, runId, actorId, action: 'promotion.requested',
      resourceId: runId, result: 'success', evidenceRef: decision.eventId,
      detail: { target: 'production-live', rule: 'Promotion needs a new Production authorization. A Dev/Test PASS is not inherited.' },
    });
    return ticket;
  }

  /** Production side: registers the same query text as a NEW Production query. Nothing else carries over. */
  async receivePromotion(ticket: PromotionTicket, queryText: string, requesterId: string, actorId: string): Promise<string> {
    if (ticket.sourceEnvironment === this.env) throw new Error('Promotion must cross environments');
    const queryId = await this.registerQuery(queryText, requesterId, { promotedFrom: ticket });
    await this.ledger.append({
      queryId, actorId, action: 'promotion.received', resourceId: queryId, result: 'success',
      evidenceRef: `${ticket.sourceEnvironment}:${ticket.sourceDecisionEventId}`,
      detail: { ticket, note: 'Reference only. Production needs its own acceptance approval, run, tests and decision.' },
    });
    return queryId;
  }

  /** A correction never edits history: it is a new event that points at the old one. */
  async correct(eventId: string, actorId: string, reason: string): Promise<LedgerEvent> {
    const old = (await this.events()).find((x) => x.eventId === eventId);
    if (!old) throw new Error(`Event ${eventId} is not in ${this.env}`);
    return await this.ledger.append({
      queryId: old.queryId, acceptanceId: old.acceptanceId, runId: old.runId, actorId, action: 'correction.recorded',
      resourceId: old.resourceId, beforeRef: `event:${eventId}`, result: 'success', detail: { reason },
    });
  }
}
