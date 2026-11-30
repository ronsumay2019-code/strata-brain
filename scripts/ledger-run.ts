/**
 * One Full Run of the Backend Activity Ledger, recorded by the ledger itself.
 *
 *   npm run ledger:run
 *     Dev/Test: query -> acceptance -> approval -> authorization -> run -> product ->
 *     Repro + Provenance -> decision -> promotion request.
 *     Production/Live: the promotion opens a NEW query and acceptance. Without a new
 *     Production approval the run is denied and the decision is HOLD.
 *
 *   npm run ledger:production -- --phrase "ACCEPTANCE MADE" --evidence "<where Ron wrote it>"
 *     Continues Production/Live with its own approval, run, tests and decision.
 *
 * Both write the Back-End Touch Report to docs/ledger-proof/TOUCH-REPORT.md.
 * "production-live" here is a second, separate local store, not a deployed server.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../backend/ledger/canonical';
import { ActivityLedger } from '../backend/ledger/ledger';
import { StrataBackend } from '../backend/ledger/lifecycle';
import { productHash, provenanceTest, reproTest, runShape, type ReproObservation } from '../backend/ledger/proofs';
import { generateTouchReport } from '../backend/ledger/touch-report';
import type { AcceptanceSpec, EnvironmentId } from '../backend/ledger/types';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs', 'ledger-proof');
const STORES = join(OUT, 'stores');
const EVIDENCE = join(OUT, 'evidence');
const RUNNER = 'strata-backend';
const REQUESTER = 'ron';

/** Ron's own words from the 2026-11-30 realignment, verbatim. */
export const QUERY_TEXT =
  'Your part: Backend Activity Ledger. Event logging, audit trail, provenance records, with Environment ID on every event. ' +
  'Append-only, backend-controlled, integrity checks. ' +
  'Deliverable: 1 Finished Product + 1 Back-End Touch Report, proven by Repro + Provenance.';

const DEV_APPROVAL = {
  phrase: 'Acceptance made',
  evidence: 'project-thread 2026-11-30T11:28:46Z, Ron: "Acceptance made" (approves the Draft v0.1 ledger proposal)',
};

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

function spec(version: string): AcceptanceSpec {
  return {
    version,
    functionalSpecs: [
      'SB-008: every event records the 13 Draft v0.1 fields',
      'SB-009: two separate stores, dev-test and production-live; Environment ID on every event',
      'Append-only: no update or delete path; a correction is a new event pointing to the old one',
      'Backend-controlled: Event ID, Environment ID and Timestamp are set by the backend only',
      'Integrity: hash chain per environment; verify() recomputes it',
      'Lifecycle: query, acceptance (missing specs = HOLD), authorization, run, product, tests, decision',
      'Promotion is a new Production authorization; a Dev/Test PASS is never inherited',
      'Touch Report is generated from the ledger and ends with the integrity check and the decision',
    ],
    nonfunctionalSpecs: [
      'Typecheck passes (tsc --noEmit)',
      'No shared writable state between environments',
      'Anyone can re-verify the committed ledgers with npm run ledger:verify',
    ],
    deliverable: '1 Finished Product (backend/ledger) + 1 Back-End Touch Report (docs/ledger-proof/TOUCH-REPORT.md)',
    testMethod: 'Repro Test (replay in a fresh store, same shape + product + test outcome) and Provenance Test (verified chain from verbatim query to product hash)',
    expectedOutcomes: ['Typecheck exit 0', 'Ledger test suite: 0 failures', 'Repro PASS', 'Provenance PASS', 'Decision PASS'],
    approvalAuthority: REQUESTER,
  };
}

function productFiles(): string[] {
  return git('ls-files', 'backend/ledger').split('\n').filter(Boolean);
}

function productVersion(): string {
  const dirty = git('status', '--porcelain', '--', 'backend/ledger');
  if (dirty) throw new Error(`backend/ledger has uncommitted changes; commit before a run:\n${dirty}`);
  return `0.1.0+${git('rev-parse', '--short=12', 'HEAD')}`;
}

function runTool(b: StrataBackend, runId: string, label: string, cmd: string, args: string[], shownCmd = cmd): { passed: number; failed: number; ok: boolean } {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  const output = `$ ${shownCmd} ${args.join(' ')}\n${r.stdout ?? ''}${r.stderr ?? ''}\nexit ${r.status}\n`;
  mkdirSync(EVIDENCE, { recursive: true });
  const logPath = join(EVIDENCE, `${b.env}-${runId}-${label}.log`);
  writeFileSync(logPath, output);
  const passed = Number(/^# pass (\d+)/m.exec(output)?.[1] ?? 0);
  const failed = Number(/^# fail (\d+)/m.exec(output)?.[1] ?? 0);
  const ok = r.status === 0 && failed === 0;
  b.toolCall(runId, RUNNER, label, ok ? 'success' : 'failure', {
    evidenceRef: `${relative(ROOT, logPath)}#sha256:${sha256(output)}`,
    detail: { command: `${shownCmd} ${args.join(' ')}`, exitCode: r.status, summary: label === 'ledger-tests' ? `${passed} pass, ${failed} fail` : `exit ${r.status}` },
  });
  return { passed, failed, ok };
}

/** Steps 3-5 for an approved acceptance. Returns what Repro compares. */
function executeRun(b: StrataBackend, acceptanceId: string, version: string): { runId: string; obs: ReproObservation } {
  const auth = b.authorizeExecution(acceptanceId, RUNNER, '1');
  if (!auth.authorized) throw new Error(`Execution denied: ${auth.reasons.join('; ')}`);
  const runId = auth.runId;
  b.startRun(runId, RUNNER);
  runTool(b, runId, 'typecheck', 'npx', ['tsc', '--noEmit', '-p', 'tsconfig.json']);
  const tests = runTool(b, runId, 'ledger-tests', process.execPath, ['--import', 'tsx', '--test', 'backend/ledger/ledger.test.ts'], 'node');
  const v = b.ledger.verify();
  b.backendOp(runId, RUNNER, 'ledger.verify', v.status === 'PASS' ? 'success' : 'failure', {
    afterRef: `head:${v.headHash}`, detail: { summary: `${v.status}, ${v.eventCount} events` },
  });
  b.completeRun(runId, RUNNER);
  b.recordProduct(runId, RUNNER, { artifactId: 'strata-backend-activity-ledger', version, location: 'backend/ledger', files: productFiles(), rootDir: ROOT });
  const events = b.ledger.readAll();
  return { runId, obs: { shape: runShape(events, runId), productHash: productHash(events, runId), testsPassed: tests.passed, testsFailed: tests.failed } };
}

/** Full lifecycle in one environment from an already registered query. */
function lifecycle(b: StrataBackend, queryId: string, approval: { phrase: string; evidence: string }, version: string, reproStore: string, compareWith?: ReproObservation) {
  const a = b.createAcceptance(queryId, spec('1'), RUNNER);
  if (a.status !== 'PENDING_APPROVAL') throw new Error(`Acceptance HOLD: ${a.missing.join(', ')}`);
  return runApproved(b, queryId, a.acceptanceId, approval, version, reproStore, compareWith);
}

function runApproved(b: StrataBackend, queryId: string, acceptanceId: string, approval: { phrase: string; evidence: string }, version: string, reproStore: string, compareWith?: ReproObservation) {
  if (!b.approveAcceptance(acceptanceId, REQUESTER, approval.phrase, approval.evidence)) throw new Error('Approval rejected');
  const { runId, obs } = executeRun(b, acceptanceId, version);

  // Repro: the same accepted query, executed again in a fresh store of the same environment.
  if (existsSync(reproStore)) throw new Error(`Repro store already exists: ${reproStore}`);
  const replay = new StrataBackend(new ActivityLedger(b.env, reproStore), { runPermissions: [RUNNER] });
  const rq = replay.registerQuery(b.queryText(queryId), REQUESTER, { replayOf: queryId });
  const ra = replay.createAcceptance(rq, spec('1'), RUNNER);
  replay.approveAcceptance(ra.acceptanceId, REQUESTER, approval.phrase, `replay of ${acceptanceId}: ${approval.evidence}`);
  const second = executeRun(replay, ra.acceptanceId, version).obs;
  const repro = reproTest(obs, second, {
    environment: b.env, original: runId, replayStore: relative(ROOT, reproStore), sameQueryText: true, sameAcceptanceSpec: true,
    ...(compareWith ? { crossEnvironmentShapeMatchesDevTest: JSON.stringify(compareWith.shape) === JSON.stringify(obs.shape) && compareWith.productHash === obs.productHash } : {}),
  }, `${relative(ROOT, replay.ledger.file)}#head:${replay.ledger.headHash}`);
  if (compareWith && !(repro.conditions as { crossEnvironmentShapeMatchesDevTest: boolean }).crossEnvironmentShapeMatchesDevTest) repro.passed = false;
  b.recordTest(runId, RUNNER, 'repro', repro);

  // Provenance: verified chain from the verbatim query to the product hash on disk.
  b.recordTest(runId, RUNNER, 'provenance', provenanceTest(b.ledger, runId, ROOT, `${relative(ROOT, b.ledger.file)}#run:${runId}`));

  const d = b.decide({ queryId, acceptanceId, runId }, RUNNER);
  return { acceptanceId, runId, obs, decision: d.decision, reasons: d.reasons };
}

function store(env: EnvironmentId, suffix = ''): string {
  return join(STORES, env + suffix);
}

function writeReport(): string {
  const appendix = [
    '## Instrumentation boundary',
    '',
    '- Inside: every lifecycle step and every tool call the run script makes (typecheck, ledger test suite, ledger verify), with its output log hashed as evidence.',
    '- Outside: the writing of this code in the project thread (model calls) happened before the run. Its evidence is the git commit named in the product version, not a ledger event. Model calls recorded: 0, and that is stated, not hidden.',
    '- "production-live" is a second local store with its own marker, chain and authorization. It is not a deployed server. A real deployment target is a separate decision.',
    '- Repro proves the run is repeatable. It does not prove the product is correct. Provenance proves where the product came from. It does not prove quality.',
    '',
    '## Re-check it yourself',
    '',
    '```',
    'npm ci',
    'npm run ledger:verify   # recomputes every chain and every product hash',
    'npm run ledger:test     # the ledger test suite (tamper, separation, HOLD rules)',
    '```',
  ];
  const md = generateTouchReport('Back-End Touch Report: Strata Brain Activity Ledger', [
    { environmentId: 'dev-test', file: join(store('dev-test'), 'dev-test.ledger.jsonl'), note: 'Dev/Test store' },
    { environmentId: 'production-live', file: join(store('production-live'), 'production-live.ledger.jsonl'), note: 'Production/Live store, local, separate from Dev/Test' },
  ], ROOT, appendix);
  const path = join(OUT, 'TOUCH-REPORT.md');
  writeFileSync(path, md);
  return path;
}

function devAndPromote(): void {
  if (existsSync(STORES)) throw new Error(`${relative(ROOT, STORES)} already exists. Ledgers are append-only; move it aside to start a new proof.`);
  const version = productVersion();

  const dev = new StrataBackend(new ActivityLedger('dev-test', store('dev-test')), { runPermissions: [RUNNER] });
  const dq = dev.registerQuery(QUERY_TEXT, REQUESTER);
  const d = lifecycle(dev, dq, DEV_APPROVAL, version, store('dev-test', '-repro'));
  console.log(`dev-test: run ${d.runId} decision ${d.decision}`);
  if (d.decision !== 'PASS') { writeReport(); throw new Error(`Dev/Test decision ${d.decision}: ${d.reasons.join('; ')}`); }

  const ticket = dev.requestPromotion(d.runId, RUNNER);
  const prod = new StrataBackend(new ActivityLedger('production-live', store('production-live')), { runPermissions: [RUNNER] });
  const pq = prod.receivePromotion(ticket, QUERY_TEXT, REQUESTER, RUNNER);
  const pa = prod.createAcceptance(pq, spec('1'), RUNNER);
  const denied = prod.authorizeExecution(pa.acceptanceId, RUNNER, '1');
  const pd = prod.decide({ queryId: pq, acceptanceId: pa.acceptanceId, runId: null }, RUNNER);
  console.log(`production-live: authorized=${denied.authorized} decision ${pd.decision}`);
  console.log(`report: ${relative(ROOT, writeReport())}`);
}

function continueProduction(phrase: string, evidence: string): void {
  const version = productVersion();
  const prod = new StrataBackend(new ActivityLedger('production-live', store('production-live')), { runPermissions: [RUNNER] });
  const events = prod.ledger.readAll();
  const acc = events.filter((e) => e.action === 'acceptance.created').at(-1);
  if (!acc) throw new Error('No Production acceptance to approve. Run ledger:run first.');
  const devEvents = new ActivityLedger('dev-test', store('dev-test')).readAll();
  const devRun = devEvents.filter((e) => e.action === 'decision.recorded' && e.detail.decision === 'PASS').at(-1)!.runId!;
  const devObs: ReproObservation = { shape: runShape(devEvents, devRun), productHash: productHash(devEvents, devRun), testsPassed: 0, testsFailed: 0 };
  const p = runApproved(prod, acc.queryId, acc.acceptanceId!, { phrase, evidence }, version, store('production-live', '-repro'), devObs);
  console.log(`production-live: run ${p.runId} decision ${p.decision}`);
  console.log(`report: ${relative(ROOT, writeReport())}`);
  if (p.decision !== 'PASS') process.exitCode = 1;
}

const args = process.argv.slice(2);
if (args[0] === 'production') {
  const get = (flag: string) => { const i = args.indexOf(flag); return i === -1 ? '' : args[i + 1] ?? ''; };
  const phrase = get('--phrase');
  const evidence = get('--evidence');
  if (!phrase || !evidence) throw new Error('Usage: npm run ledger:production -- --phrase "<Ron\'s words>" --evidence "<where he wrote them>"');
  continueProduction(phrase, evidence);
} else {
  devAndPromote();
}
