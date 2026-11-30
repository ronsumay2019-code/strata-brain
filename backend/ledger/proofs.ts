/**
 * Repro Test (SB-006) and Provenance Test (SB-007).
 * These prove the system works. Repro does not prove the product is correct, and
 * provenance does not prove its quality: each proves exactly what its conditions say.
 */
import { relative } from 'node:path';
import { sha256 } from './canonical';
import { productManifest } from './lifecycle';
import type { ActivityLedger } from './ledger';
import type { LedgerEvent, TestRecord } from './types';

/** Ordered action:result pairs of one run, up to and including the product. */
export function runShape(events: LedgerEvent[], runId: string): string[] {
  const run = events.filter((e) => e.runId === runId);
  const end = run.findIndex((e) => e.action === 'product.recorded');
  return (end === -1 ? run : run.slice(0, end + 1)).map((e) => `${e.action}:${e.result}`);
}

export function productHash(events: LedgerEvent[], runId: string): string | null {
  return events.find((e) => e.runId === runId && e.action === 'product.recorded')?.afterRef ?? null;
}

export interface ReproObservation {
  shape: string[];
  productHash: string | null;
  testsPassed: number;
  testsFailed: number;
}

/** Same accepted query, executed again in a fresh store: same shape, same product, same test outcome. */
export function reproTest(original: ReproObservation, replay: ReproObservation, conditions: Record<string, unknown>, evidenceRef: string): TestRecord {
  const passed =
    JSON.stringify(original.shape) === JSON.stringify(replay.shape) &&
    original.productHash !== null &&
    original.productHash === replay.productHash &&
    original.testsFailed === 0 && replay.testsFailed === 0 &&
    original.testsPassed === replay.testsPassed;
  return { conditions, expected: original, actual: replay, passed, evidenceRef };
}

const ORDER: LedgerEvent['action'][] = [
  'query.registered', 'acceptance.created', 'acceptance.approved', 'run.authorized', 'run.started', 'run.completed', 'product.recorded',
];

/** Trace the product back to the verbatim query through an unbroken, verified chain. */
export function provenanceTest(ledger: ActivityLedger, runId: string, rootDir: string, evidenceRef: string): TestRecord {
  const checks: Record<string, boolean> = {};
  const verify = ledger.verify();
  checks.chainIntegrity = verify.status === 'PASS';

  const events = ledger.readAll();
  const auth = events.find((e) => e.action === 'run.authorized' && e.runId === runId);
  const queryId = auth?.queryId;
  const acceptanceId = auth?.acceptanceId;
  const runEvents = events.filter((e) => e.runId === runId);

  checks.everyRunEventCarriesIds = !!auth && runEvents.every((e) =>
    e.queryId === queryId && e.acceptanceId === acceptanceId && e.environmentId === ledger.environmentId && !!e.eventId && !!e.integrityRef);

  const positions = ORDER.map((action) =>
    events.findIndex((e) => e.action === action && e.queryId === queryId && (e.runId === runId || e.runId === null) &&
      (action === 'query.registered' || e.acceptanceId === acceptanceId)));
  checks.lifecycleInOrder = positions.every((p, i) => p !== -1 && (i === 0 || p > positions[i - 1]));

  const q = events.find((e) => e.action === 'query.registered' && e.queryId === queryId);
  checks.queryVerbatim = !!q && sha256(q.detail.text as string) === q.detail.textSha256 && q.afterRef === `sha256:${q.detail.textSha256}`;

  const product = runEvents.find((e) => e.action === 'product.recorded');
  let recomputed: string | null = null;
  if (product) {
    const recorded = product.detail.manifest as { files: { path: string }[]; sha256: string };
    try {
      recomputed = productManifest(rootDir, recorded.files.map((f) => f.path)).sha256;
    } catch {
      recomputed = null;
    }
    checks.productMatchesFiles = recomputed === recorded.sha256 && product.afterRef === `sha256:${recorded.sha256}`;
  } else {
    checks.productMatchesFiles = false;
  }

  const passed = Object.values(checks).every(Boolean);
  return {
    conditions: { environment: ledger.environmentId, runId, ledgerFile: relative(rootDir, ledger.file), eventCount: verify.eventCount },
    expected: Object.fromEntries(Object.keys(checks).map((k) => [k, true])),
    actual: { ...checks, recomputedProductSha256: recomputed, verifyErrors: verify.errors.slice(0, 3) },
    passed,
    evidenceRef,
  };
}
