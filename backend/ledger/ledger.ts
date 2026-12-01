/**
 * ActivityLedger: one append-only, hash-chained ledger per environment (SB-008, SB-009).
 *
 * - Append only: no update or delete method. A correction is a new event pointing to the old one.
 * - Backend-controlled: Event ID, Environment ID, Timestamp, seq, prevHash and integrityRef are
 *   set here. A caller that supplies any of them is refused.
 * - Integrity: integrityRef = sha256(prevHash + canonical event body). verify() recomputes the
 *   whole chain, so an edited, removed or reordered event is a FAIL.
 * - Separation: the store is bound to one environment (stamped directory, or a database token
 *   that maps to one schema), so the two environments never share a store.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { canonicalJson, sha256 } from './canonical.js';
import { parseJsonl, type LedgerStore } from './store.js';
import {
  ACTIONS,
  BACKEND_ONLY_FIELDS,
  ENVIRONMENTS,
  type EnvironmentId,
  type LedgerEvent,
  type LedgerEventInput,
  type VerifyResult,
} from './types.js';

export const GENESIS = 'GENESIS';
const RESULTS = ['success', 'failure', 'denied', 'interrupted'];

export interface LedgerOptions {
  /** Clock override for tests. Must return an ISO 8601 string with a timezone. */
  now?: () => string;
}

/** Hash of an event without its integrityRef, chained to prevHash. */
export function computeIntegrity(event: Omit<LedgerEvent, 'integrityRef'> | LedgerEvent): string {
  const { integrityRef: _drop, ...body } = event as LedgerEvent;
  void _drop;
  return sha256(event.prevHash + canonicalJson(body));
}

export class ActivityLedger {
  private seq = 0;
  private head = GENESIS;
  private readonly now: () => string;

  private constructor(readonly environmentId: EnvironmentId, readonly store: LedgerStore, options: LedgerOptions) {
    this.now = options.now ?? (() => new Date().toISOString());
  }

  /** Open a store. Refuses a store bound to the other environment, or a broken chain. */
  static async open(environmentId: EnvironmentId, store: LedgerStore, options: LedgerOptions = {}): Promise<ActivityLedger> {
    if (!ENVIRONMENTS.includes(environmentId)) throw new Error(`Unknown environment: ${environmentId}`);
    if (store.environmentId !== environmentId) {
      throw new Error(`Environment separation: store belongs to ${store.environmentId}, not ${environmentId}`);
    }
    const ledger = new ActivityLedger(environmentId, store, options);
    const existing = await store.readAll();
    if (existing.length > 0) {
      const check = verifyEvents(existing, environmentId);
      if (check.status !== 'PASS') throw new Error(`Refusing to append to a broken chain: ${check.errors[0]}`);
      const last = existing[existing.length - 1];
      ledger.seq = last.seq;
      ledger.head = last.integrityRef;
    }
    return ledger;
  }

  get label(): string {
    return this.store.label;
  }

  get headHash(): string {
    return this.head;
  }

  /** The only write path. */
  async append(input: LedgerEventInput): Promise<LedgerEvent> {
    for (const field of BACKEND_ONLY_FIELDS) {
      if (field in (input as object)) throw new Error(`Backend-controlled field supplied by caller: ${field}`);
    }
    if (!ACTIONS.includes(input.action)) throw new Error(`Unknown action: ${String(input.action)}`);
    if (!RESULTS.includes(input.result)) throw new Error(`Unknown result: ${String(input.result)}`);
    for (const key of ['queryId', 'actorId', 'resourceId'] as const) {
      if (!input[key]) throw new Error(`Missing required field: ${key}`);
    }

    const body: Omit<LedgerEvent, 'integrityRef'> = {
      eventId: `evt_${randomUUID()}`,
      queryId: input.queryId,
      acceptanceId: input.acceptanceId ?? null,
      runId: input.runId ?? null,
      environmentId: this.environmentId,
      timestamp: this.now(),
      actorId: input.actorId,
      action: input.action,
      resourceId: input.resourceId,
      beforeRef: input.beforeRef ?? null,
      afterRef: input.afterRef ?? null,
      result: input.result,
      evidenceRef: input.evidenceRef ?? null,
      seq: this.seq + 1,
      prevHash: this.head,
      detail: input.detail ?? {},
    };
    const event: LedgerEvent = { ...body, integrityRef: computeIntegrity(body) };

    await this.store.insert(event);
    this.seq = event.seq;
    this.head = event.integrityRef;
    return Object.freeze(structuredClone(event));
  }

  /** Read-only copy of every event, in order, straight from the store. */
  readAll(): Promise<LedgerEvent[]> {
    return this.store.readAll();
  }

  /** Recompute the chain from the store. */
  async verify(): Promise<VerifyResult> {
    return verifyEvents(await this.store.readAll(), this.environmentId);
  }
}

const REQUIRED_FIELDS: (keyof LedgerEvent)[] = [
  'eventId', 'queryId', 'acceptanceId', 'runId', 'environmentId', 'timestamp', 'actorId',
  'action', 'resourceId', 'beforeRef', 'afterRef', 'result', 'evidenceRef', 'integrityRef',
  'seq', 'prevHash', 'detail',
];
const TZ_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** Standalone verifier over any list of events. */
export function verifyEvents(events: LedgerEvent[], environmentId: EnvironmentId): VerifyResult {
  const errors: string[] = [];
  let prev = GENESIS;
  const seen = new Set<string>();
  events.forEach((event, i) => {
    const where = `event ${i + 1}`;
    for (const f of REQUIRED_FIELDS) if (!(f in event)) errors.push(`${where}: missing field ${f}`);
    if (event.environmentId !== environmentId) errors.push(`${where}: environment ${event.environmentId} in ${environmentId} store`);
    if (event.seq !== i + 1) errors.push(`${where}: seq ${event.seq}, expected ${i + 1}`);
    if (event.prevHash !== prev) errors.push(`${where}: prevHash does not match previous event`);
    if (computeIntegrity(event) !== event.integrityRef) errors.push(`${where}: integrityRef does not match content`);
    if (!TZ_ISO.test(event.timestamp)) errors.push(`${where}: timestamp lacks a timezone`);
    if (seen.has(event.eventId)) errors.push(`${where}: duplicate eventId`);
    seen.add(event.eventId);
    prev = event.integrityRef;
  });
  return { status: errors.length === 0 ? 'PASS' : 'FAIL', environmentId, eventCount: events.length, headHash: prev, errors };
}

/** Re-check a committed JSONL ledger file. */
export function verifyLedgerFile(file: string, environmentId: EnvironmentId): VerifyResult {
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((l) => l.length > 0) : [];
  const events: LedgerEvent[] = [];
  const errors: string[] = [];
  lines.forEach((line, i) => {
    try { events.push(JSON.parse(line) as LedgerEvent); } catch { errors.push(`line ${i + 1}: not valid JSON`); }
  });
  const result = verifyEvents(events, environmentId);
  if (errors.length) return { ...result, status: 'FAIL', errors: [...errors, ...result.errors] };
  return result;
}

export { parseJsonl };
