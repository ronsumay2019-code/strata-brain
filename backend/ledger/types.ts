/**
 * Strata Brain Backend Activity Ledger: types.
 * Spec: "Dual-Environment Execution & Acceptance Specification, Draft v0.1".
 * The 13 ledger fields (SB-008) are the first 13 properties of LedgerEvent.
 */

/** SB-009: the two environments. They never share a store. */
export type EnvironmentId = 'dev-test' | 'production-live';
export const ENVIRONMENTS: readonly EnvironmentId[] = ['dev-test', 'production-live'];

/** Result of one recorded action. */
export type EventResult = 'success' | 'failure' | 'denied' | 'interrupted';

/** SB-010: acceptance decision. */
export type Decision = 'PASS' | 'HOLD' | 'FAIL';

/** Every action the backend can record. Anything else is rejected. */
export const ACTIONS = [
  'query.registered',
  'acceptance.created',
  'acceptance.hold',
  'acceptance.approval.rejected',
  'acceptance.approved',
  'run.authorized',
  'run.denied',
  'run.started',
  'model.call',
  'tool.call',
  'backend.op',
  'run.error',
  'run.retry',
  'run.interrupted',
  'run.completed',
  'product.recorded',
  'test.repro',
  'test.provenance',
  'decision.recorded',
  'promotion.requested',
  'promotion.received',
  'correction.recorded',
] as const;
export type Action = (typeof ACTIONS)[number];

/** One ledger record. Fields 1-13 are the Draft v0.1 fields. */
export interface LedgerEvent {
  /** 1. Event ID (backend-generated) */
  eventId: string;
  /** 2. Query ID */
  queryId: string;
  /** 3. Acceptance ID (null before an acceptance exists) */
  acceptanceId: string | null;
  /** 4. Run ID (null before execution is authorized) */
  runId: string | null;
  /** 5. Environment ID (backend-set, from the store, never from the caller) */
  environmentId: EnvironmentId;
  /** 6. Timestamp, ISO 8601 with timezone (backend-generated) */
  timestamp: string;
  /** 7. Actor ID */
  actorId: string;
  /** 8. Action */
  action: Action;
  /** 9. Resource ID */
  resourceId: string;
  /** 10a. Before reference */
  beforeRef: string | null;
  /** 10b. After reference */
  afterRef: string | null;
  /** 11. Result */
  result: EventResult;
  /** 12. Evidence reference */
  evidenceRef: string | null;
  /** 13. Integrity reference: sha256(prevHash + canonical event body) */
  integrityRef: string;

  /** Position in this environment's chain, starting at 1. */
  seq: number;
  /** integrityRef of the previous event, or GENESIS for the first. */
  prevHash: string;
  /** Structured detail (verbatim query text, spec, test conditions...). */
  detail: Record<string, unknown>;
}

/** What a caller may supply. Event ID, Environment ID, Timestamp and integrity are backend-only. */
export interface LedgerEventInput {
  queryId: string;
  acceptanceId?: string | null;
  runId?: string | null;
  actorId: string;
  action: Action;
  resourceId: string;
  beforeRef?: string | null;
  afterRef?: string | null;
  result: EventResult;
  evidenceRef?: string | null;
  detail?: Record<string, unknown>;
}

/** Fields only the backend may set. A caller that supplies one is refused. */
export const BACKEND_ONLY_FIELDS = ['eventId', 'environmentId', 'timestamp', 'integrityRef', 'seq', 'prevHash'] as const;

export interface VerifyResult {
  status: 'PASS' | 'FAIL';
  environmentId: EnvironmentId;
  eventCount: number;
  headHash: string;
  errors: string[];
}

/** SB-002: acceptance contract. Every field is required; a missing one = HOLD (SB-003). */
export interface AcceptanceSpec {
  version: string;
  functionalSpecs: string[];
  nonfunctionalSpecs: string[];
  deliverable: string;
  testMethod: string;
  expectedOutcomes: string[];
  approvalAuthority: string;
}

export interface TestRecord {
  conditions: Record<string, unknown>;
  expected: unknown;
  actual: unknown;
  passed: boolean;
  evidenceRef: string;
}
