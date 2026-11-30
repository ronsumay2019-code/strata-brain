/**
 * ActivityLedger: one append-only, hash-chained store per environment (SB-008, SB-009).
 *
 * - Append only: the class has no update or delete method. Lines are written with the
 *   'a' (append) flag. A correction is a new event pointing to the old one.
 * - Backend-controlled: Event ID, Environment ID, Timestamp, seq, prevHash and
 *   integrityRef are set here. A caller that supplies any of them is refused.
 * - Integrity: integrityRef = sha256(prevHash + canonical event body). verify()
 *   recomputes the whole chain, so an edited, removed or reordered line is a FAIL.
 * - Separation: a store directory is stamped with its environment on first use.
 *   Opening it as the other environment throws, so the two never share a store.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { canonicalJson, sha256 } from './canonical';
import {
  ACTIONS,
  BACKEND_ONLY_FIELDS,
  ENVIRONMENTS,
  type EnvironmentId,
  type LedgerEvent,
  type LedgerEventInput,
  type VerifyResult,
} from './types';

export const GENESIS = 'GENESIS';
const MARKER = 'ENVIRONMENT';
const RESULTS = ['success', 'failure', 'denied', 'interrupted'];

export interface LedgerOptions {
  /** Clock override for tests. Must return an ISO 8601 string with a timezone. */
  now?: () => string;
}

export function ledgerFile(dir: string, env: EnvironmentId): string {
  return join(dir, `${env}.ledger.jsonl`);
}

/** Hash of an event without its integrityRef, chained to prevHash. */
export function computeIntegrity(event: Omit<LedgerEvent, 'integrityRef'> | LedgerEvent): string {
  const { integrityRef: _drop, ...body } = event as LedgerEvent;
  void _drop;
  return sha256(event.prevHash + canonicalJson(body));
}

export class ActivityLedger {
  readonly environmentId: EnvironmentId;
  readonly file: string;
  private readonly now: () => string;
  private seq = 0;
  private head = GENESIS;

  constructor(environmentId: EnvironmentId, dir: string, options: LedgerOptions = {}) {
    if (!ENVIRONMENTS.includes(environmentId)) throw new Error(`Unknown environment: ${environmentId}`);
    this.environmentId = environmentId;
    this.now = options.now ?? (() => new Date().toISOString());
    mkdirSync(dir, { recursive: true });

    const marker = join(dir, MARKER);
    if (existsSync(marker)) {
      const stamped = readFileSync(marker, 'utf8').trim();
      if (stamped !== environmentId) {
        throw new Error(`Environment separation: store at ${dir} belongs to ${stamped}, not ${environmentId}`);
      }
    } else {
      writeFileSync(marker, environmentId + '\n', { flag: 'wx' });
    }

    this.file = ledgerFile(dir, environmentId);
    const existing = this.readAll();
    if (existing.length > 0) {
      const check = this.verify();
      if (check.status !== 'PASS') throw new Error(`Refusing to append to a broken chain: ${check.errors[0]}`);
      const last = existing[existing.length - 1];
      this.seq = last.seq;
      this.head = last.integrityRef;
    }
  }

  /** The only write path. */
  append(input: LedgerEventInput): LedgerEvent {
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

    appendFileSync(this.file, JSON.stringify(event) + '\n', { flag: 'a' });
    this.seq = event.seq;
    this.head = event.integrityRef;
    return Object.freeze(structuredClone(event));
  }

  /** Read-only copy of every event, in order. */
  readAll(): LedgerEvent[] {
    if (!existsSync(this.file)) return [];
    return readFileSync(this.file, 'utf8')
      .split('\n')
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as LedgerEvent);
  }

  get headHash(): string {
    return this.head;
  }

  /** Recompute the chain from the file on disk. */
  verify(): VerifyResult {
    return verifyLedgerFile(this.file, this.environmentId);
  }
}

const REQUIRED_FIELDS: (keyof LedgerEvent)[] = [
  'eventId', 'queryId', 'acceptanceId', 'runId', 'environmentId', 'timestamp', 'actorId',
  'action', 'resourceId', 'beforeRef', 'afterRef', 'result', 'evidenceRef', 'integrityRef',
  'seq', 'prevHash', 'detail',
];
const TZ_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** Standalone verifier: anyone can re-check a committed ledger file. */
export function verifyLedgerFile(file: string, environmentId: EnvironmentId): VerifyResult {
  const errors: string[] = [];
  let prev = GENESIS;
  let count = 0;
  const seen = new Set<string>();
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((l) => l.length > 0) : [];

  lines.forEach((line, i) => {
    const where = `line ${i + 1}`;
    let event: LedgerEvent;
    try {
      event = JSON.parse(line) as LedgerEvent;
    } catch {
      errors.push(`${where}: not valid JSON`);
      return;
    }
    count++;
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

  return { status: errors.length === 0 ? 'PASS' : 'FAIL', environmentId, eventCount: count, headHash: prev, errors };
}
