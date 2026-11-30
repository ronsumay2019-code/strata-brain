/**
 * One Full Run of the Backend Activity Ledger, recorded by the ledger itself.
 *
 * Local stores (docs/ledger-proof/stores):
 *   npm run ledger:run          Dev/Test run, promotion, Production up to its own approval (HOLD)
 *   npm run ledger:production -- --phrase "ACCEPTANCE MADE" --evidence "<where Ron wrote it>"
 *
 * Cloud (Supabase stores, run inside the Vercel build; see docs/LEDGER-CLOUD.md):
 *   npm run ledger:cloud        VERCEL_ENV=preview -> dev-test, VERCEL_ENV=production -> production-live
 *
 * Every run records: query, acceptance, approval, authorization, tool calls (typecheck, ledger
 * tests), ledger verify, product manifest, Repro (replay into a separate store), Provenance and
 * the decision. A decision other than PASS exits non-zero, which fails the Vercel build.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../backend/ledger/canonical.js';
import { ActivityLedger } from '../backend/ledger/ledger.js';
import { StrataBackend, productManifest, type PromotionTicket } from '../backend/ledger/lifecycle.js';
import { productHash, provenanceTest, reproTest, runShape, type ReproObservation } from '../backend/ledger/proofs.js';
import { FileStore, SupabaseFiles, SupabaseStore, type LedgerStore, type SupabaseConfig } from '../backend/ledger/store.js';
import { generateTouchReport, type ReportSource } from '../backend/ledger/touch-report.js';
import type { AcceptanceSpec, EnvironmentId } from '../backend/ledger/types.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs', 'ledger-proof');
const STORES = join(OUT, 'stores');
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

// ---------------------------------------------------------------------------------------------
// Where things are stored

interface Sink {
  mode: 'file' | 'supabase';
  store(env: EnvironmentId, kind: 'main' | 'repro'): LedgerStore;
  /** Save an evidence file; returns its evidence reference. */
  evidence(env: EnvironmentId, name: string, content: string): Promise<string>;
}

const fileSink: Sink = {
  mode: 'file',
  store: (env, kind) => {
    const dir = join(STORES, env + (kind === 'repro' ? '-repro' : ''));
    return new FileStore(env, dir, relative(ROOT, join(dir, `${env}.ledger.jsonl`)));
  },
  evidence: async (env, name, content) => {
    const dir = join(OUT, 'evidence');
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${env}-${name}`);
    writeFileSync(path, content);
    return `${relative(ROOT, path)}#sha256:${sha256(content)}`;
  },
};

function supabaseConfig(): SupabaseConfig {
  const url = process.env.STRATA_SUPABASE_URL;
  const apiKey = process.env.STRATA_SUPABASE_KEY;
  const token = process.env.STRATA_LEDGER_TOKEN;
  if (!url || !apiKey || !token) throw new Error('STRATA_SUPABASE_URL, STRATA_SUPABASE_KEY and STRATA_LEDGER_TOKEN are required');
  return { url, apiKey, token };
}

function supabaseSink(cfg: SupabaseConfig): Sink {
  const files = new SupabaseFiles(cfg);
  return {
    mode: 'supabase',
    store: (env, kind) => new SupabaseStore(env, kind, cfg),
    evidence: async (env, name, content) => {
      const hash = sha256(content);
      const path = `evidence/${name}`;
      await files.put(path, hash, content);
      return `supabase:${env}/files/${path}#sha256:${hash}`;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The accepted contract

function spec(): AcceptanceSpec {
  return {
    version: '1',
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
      'Anyone can re-verify the ledgers (npm run ledger:verify locally, /api/ledger in the cloud)',
    ],
    deliverable: '1 Finished Product (backend/ledger) + 1 Back-End Touch Report generated from the ledger',
    testMethod: 'Repro Test (replay in a separate store: same shape + product + test outcome) and Provenance Test (verified chain from verbatim query to product hash)',
    expectedOutcomes: ['Typecheck exit 0', 'Ledger test suite: 0 failures', 'Repro PASS', 'Provenance PASS', 'Decision PASS'],
    approvalAuthority: REQUESTER,
  };
}

function productFiles(): string[] {
  return readdirSync(join(ROOT, 'backend', 'ledger')).filter((f) => !f.startsWith('.')).map((f) => `backend/ledger/${f}`).sort();
}

function productVersion(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (sha) return `0.2.0+${sha.slice(0, 12)}`;
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'backend/ledger'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (dirty) throw new Error(`backend/ledger has uncommitted changes; commit before a run:\n${dirty}`);
  return `0.2.0+${execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()}`;
}

// ---------------------------------------------------------------------------------------------
// The run

async function runTool(sink: Sink, b: StrataBackend, runId: string, label: string, cmd: string, args: string[], shownCmd = cmd) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  const output = `$ ${shownCmd} ${args.join(' ')}\n${r.stdout ?? ''}${r.stderr ?? ''}\nexit ${r.status}\n`;
  const evidenceRef = await sink.evidence(b.env, `${runId}-${label}.log`, output);
  // node --test prints its summary as "# pass N" (Node 22, TAP) or "ℹ pass N" (Node 24+, spec reporter).
  const passed = Number(/^(?:#|ℹ) pass (\d+)/m.exec(output)?.[1] ?? 0);
  const failed = Number(/^(?:#|ℹ) fail (\d+)/m.exec(output)?.[1] ?? 0);
  // A test suite that reports no passing tests proves nothing, so it does not count as success.
  const ok = r.status === 0 && failed === 0 && (label !== 'ledger-tests' || passed > 0);
  await b.toolCall(runId, RUNNER, label, ok ? 'success' : 'failure', {
    evidenceRef,
    detail: { command: `${shownCmd} ${args.join(' ')}`, exitCode: r.status, summary: label === 'ledger-tests' ? `${passed} pass, ${failed} fail` : `exit ${r.status}` },
  });
  return { passed, failed };
}

async function executeRun(sink: Sink, b: StrataBackend, acceptanceId: string, version: string): Promise<{ runId: string; obs: ReproObservation }> {
  const auth = await b.authorizeExecution(acceptanceId, RUNNER, '1');
  if (!auth.authorized) throw new Error(`Execution denied: ${auth.reasons.join('; ')}`);
  const runId = auth.runId;
  await b.startRun(runId, RUNNER);
  await runTool(sink, b, runId, 'typecheck', 'npx', ['tsc', '--noEmit', '-p', 'tsconfig.json']);
  const tests = await runTool(sink, b, runId, 'ledger-tests', process.execPath, ['--import', 'tsx', '--test', 'backend/ledger/ledger.test.ts'], 'node');
  const v = await b.ledger.verify();
  await b.backendOp(runId, RUNNER, 'ledger.verify', v.status === 'PASS' ? 'success' : 'failure', {
    afterRef: `head:${v.headHash}`, detail: { summary: `${v.status}, ${v.eventCount} events` },
  });
  await b.completeRun(runId, RUNNER);
  await b.recordProduct(runId, RUNNER, {
    artifactId: 'strata-backend-activity-ledger', version, location: 'backend/ledger', manifest: productManifest(ROOT, productFiles()),
  });
  const events = await b.ledger.readAll();
  return { runId, obs: { shape: runShape(events, runId), productHash: productHash(events, runId), testsPassed: tests.passed, testsFailed: tests.failed } };
}

interface Approval { phrase: string; evidence: string }

/** Approval -> run -> Repro -> Provenance -> decision, for an acceptance already created. */
async function runApproved(sink: Sink, b: StrataBackend, queryId: string, acceptanceId: string, approval: Approval, version: string, compareWith?: ReproObservation) {
  if (!(await b.approveAcceptance(acceptanceId, REQUESTER, approval.phrase, approval.evidence))) throw new Error('Approval rejected');
  const { runId, obs } = await executeRun(sink, b, acceptanceId, version);

  // Repro: the same accepted query, executed again into a separate store of the same environment.
  const replayStore = sink.store(b.env, 'repro');
  const replay = new StrataBackend(await ActivityLedger.open(b.env, replayStore), { runPermissions: [RUNNER] });
  const rq = await replay.registerQuery(await b.queryText(queryId), REQUESTER, { replayOf: queryId });
  const ra = await replay.createAcceptance(rq, spec(), RUNNER);
  await replay.approveAcceptance(ra.acceptanceId, REQUESTER, approval.phrase, `replay of ${acceptanceId}: ${approval.evidence}`);
  const second = (await executeRun(sink, replay, ra.acceptanceId, version)).obs;
  const crossEnv = compareWith ? JSON.stringify(compareWith.shape) === JSON.stringify(obs.shape) && compareWith.productHash === obs.productHash : undefined;
  const repro = reproTest(obs, second, {
    environment: b.env, original: runId, replayStore: replayStore.label, sameQueryText: true, sameAcceptanceSpec: true,
    ...(crossEnv === undefined ? {} : { crossEnvironmentShapeMatchesDevTest: crossEnv }),
  }, `${replayStore.label}#head:${replay.ledger.headHash}`);
  if (crossEnv === false) repro.passed = false;
  await b.recordTest(runId, RUNNER, 'repro', repro);

  // Provenance: verified chain from the verbatim query to the product hash of the files here.
  await b.recordTest(runId, RUNNER, 'provenance', await provenanceTest(b.ledger, runId, ROOT, `${b.ledger.label}#run:${runId}`));

  const d = await b.decide({ queryId, acceptanceId, runId }, RUNNER);
  return { acceptanceId, runId, obs, decision: d.decision, reasons: d.reasons };
}

async function newBackend(sink: Sink, env: EnvironmentId): Promise<StrataBackend> {
  const store = sink.store(env, 'main');
  if (store instanceof SupabaseStore) await store.assertEnvironment();
  return new StrataBackend(await ActivityLedger.open(env, store), { runPermissions: [RUNNER] });
}

const APPENDIX = (mode: Sink['mode']) => [
  '## Instrumentation boundary',
  '',
  '- Inside: every lifecycle step and every tool call the run makes (typecheck, ledger test suite, ledger verify), with its output log hashed as evidence.',
  '- Outside: the writing of this code in the project thread (model calls) happened before the run. Its evidence is the git commit named in the product version. Model calls recorded: 0, and that is stated, not hidden.',
  mode === 'supabase'
    ? '- Stores: Supabase Postgres, one schema per environment, written only through token-checked functions. The database refuses UPDATE, DELETE and TRUNCATE, an event for the other environment, and any seq or prevHash that does not follow the chain head. The run executes inside the Vercel build of the deployment it belongs to.'
    : '- Stores: local JSONL files, one stamped directory per environment.',
  '- Repro proves the run is repeatable. It does not prove the product is correct. Provenance proves where the product came from. It does not prove quality.',
];

// ---------------------------------------------------------------------------------------------
// Local mode (unchanged behaviour from PR #4)

async function writeLocalReport(): Promise<string> {
  const sources: ReportSource[] = [];
  for (const env of ['dev-test', 'production-live'] as const) {
    const store = fileSink.store(env, 'main');
    sources.push({ environmentId: env, label: store.label, events: await store.readAll(), note: env === 'dev-test' ? 'Dev/Test store' : 'Production/Live store, local, separate from Dev/Test' });
  }
  const md = generateTouchReport('Back-End Touch Report: Strata Brain Activity Ledger', sources, [
    ...APPENDIX('file'), '', '## Re-check it yourself', '', '```', 'npm ci', 'npm run ledger:verify', 'npm run ledger:test', '```',
  ]);
  const path = join(OUT, 'TOUCH-REPORT.md');
  writeFileSync(path, md);
  return path;
}

async function localDevAndPromote(): Promise<void> {
  if (existsSync(STORES)) throw new Error(`${relative(ROOT, STORES)} already exists. Ledgers are append-only; move it aside to start a new proof.`);
  const version = productVersion();
  const dev = await newBackend(fileSink, 'dev-test');
  const dq = await dev.registerQuery(QUERY_TEXT, REQUESTER);
  const da = await dev.createAcceptance(dq, spec(), RUNNER);
  const d = await runApproved(fileSink, dev, dq, da.acceptanceId, DEV_APPROVAL, version);
  console.log(`dev-test: run ${d.runId} decision ${d.decision}`);
  if (d.decision !== 'PASS') { await writeLocalReport(); throw new Error(`Dev/Test decision ${d.decision}: ${d.reasons.join('; ')}`); }

  const ticket = await dev.requestPromotion(d.runId, RUNNER);
  const prod = await newBackend(fileSink, 'production-live');
  const pq = await prod.receivePromotion(ticket, QUERY_TEXT, REQUESTER, RUNNER);
  const pa = await prod.createAcceptance(pq, spec(), RUNNER);
  const denied = await prod.authorizeExecution(pa.acceptanceId, RUNNER, '1');
  const pd = await prod.decide({ queryId: pq, acceptanceId: pa.acceptanceId, runId: null }, RUNNER);
  console.log(`production-live: authorized=${denied.authorized} decision ${pd.decision}`);
  console.log(`report: ${relative(ROOT, await writeLocalReport())}`);
}

async function localProduction(approval: Approval): Promise<void> {
  const version = productVersion();
  const prod = await newBackend(fileSink, 'production-live');
  const acc = (await prod.ledger.readAll()).filter((e) => e.action === 'acceptance.created').at(-1);
  if (!acc) throw new Error('No Production acceptance to approve. Run ledger:run first.');
  const devEvents = await fileSink.store('dev-test', 'main').readAll();
  const devRun = devEvents.filter((e) => e.action === 'decision.recorded' && e.detail.decision === 'PASS').at(-1)!.runId!;
  const devObs: ReproObservation = { shape: runShape(devEvents, devRun), productHash: productHash(devEvents, devRun), testsPassed: 0, testsFailed: 0 };
  const p = await runApproved(fileSink, prod, acc.queryId, acc.acceptanceId!, approval, version, devObs);
  console.log(`production-live: run ${p.runId} decision ${p.decision}`);
  console.log(`report: ${relative(ROOT, await writeLocalReport())}`);
  if (p.decision !== 'PASS') process.exitCode = 1;
}

// ---------------------------------------------------------------------------------------------
// Cloud mode: runs inside the Vercel build, writes to Supabase

/** What Production needs from Dev/Test: a reference to its PASS, never the PASS itself. */
export interface CloudPromotion { ticket: PromotionTicket; devObservation: ReproObservation }

async function cloudRun(): Promise<void> {
  const env: EnvironmentId = process.env.VERCEL_ENV === 'production' ? 'production-live' : 'dev-test';
  const cfg = supabaseConfig();
  const sink = supabaseSink(cfg);
  const approval: Approval = { phrase: process.env.STRATA_APPROVAL_PHRASE ?? '', evidence: process.env.STRATA_APPROVAL_EVIDENCE ?? '' };
  if (!approval.phrase || !approval.evidence) throw new Error('STRATA_APPROVAL_PHRASE and STRATA_APPROVAL_EVIDENCE are required: no approval, no run (HOLD)');
  const version = productVersion();
  const b = await newBackend(sink, env);

  let queryId: string;
  let compareWith: ReproObservation | undefined;
  if (env === 'dev-test') {
    queryId = await b.registerQuery(QUERY_TEXT, REQUESTER, { deployment: process.env.VERCEL_URL ?? null });
  } else {
    const raw = process.env.STRATA_PROMOTION;
    if (!raw) throw new Error('STRATA_PROMOTION is required: Production only runs from a Dev/Test promotion (HOLD)');
    const promo = JSON.parse(raw) as CloudPromotion;
    queryId = await b.receivePromotion(promo.ticket, QUERY_TEXT, REQUESTER, RUNNER);
    compareWith = promo.devObservation;
  }
  const a = await b.createAcceptance(queryId, spec(), RUNNER);
  const r = await runApproved(sink, b, queryId, a.acceptanceId, approval, version, compareWith);
  console.log(`${env}: run ${r.runId} decision ${r.decision}`);
  if (env === 'dev-test' && r.decision === 'PASS') {
    const ticket = await b.requestPromotion(r.runId, RUNNER);
    const promo: CloudPromotion = { ticket, devObservation: r.obs };
    await sink.evidence(env, `${r.runId}-promotion.json`, JSON.stringify(promo, null, 2));
  }

  const events = await b.ledger.readAll();
  const md = generateTouchReport(`Back-End Touch Report: Strata Brain Activity Ledger (${env}, ${r.runId})`, [
    { environmentId: env, label: b.ledger.label, events, note: env === 'dev-test' ? 'Supabase, Dev/Test schema' : 'Supabase, Production/Live schema' },
  ], APPENDIX('supabase'));
  await sink.evidence(env, `${r.runId}-TOUCH-REPORT.md`, md);

  // Static landing page for the deployment; the API lives under /api.
  const site = join(ROOT, 'api-public');
  mkdirSync(site, { recursive: true });
  writeFileSync(join(site, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Strata Brain Ledger API</title><p>Strata Brain Backend Activity Ledger (${env}). Run ${r.runId}: ${r.decision}. Read it at <code>/api/ledger</code>.</p>\n`);
  if (r.decision !== 'PASS') {
    console.error(`Decision ${r.decision}: ${r.reasons.join('; ')}`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const get = (flag: string) => { const i = args.indexOf(flag); return i === -1 ? '' : args[i + 1] ?? ''; };
const main = args[0] === 'cloud' ? cloudRun()
  : args[0] === 'production' ? (() => {
    const phrase = get('--phrase'); const evidence = get('--evidence');
    if (!phrase || !evidence) throw new Error('Usage: npm run ledger:production -- --phrase "<Ron\'s words>" --evidence "<where he wrote them>"');
    return localProduction({ phrase, evidence });
  })()
  : localDevAndPromote();
main.catch((err: unknown) => { console.error(err instanceof Error ? err.message : err); process.exit(1); });
