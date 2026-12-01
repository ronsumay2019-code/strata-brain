import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ActivityLedger, verifyLedgerFile } from './ledger.js';
import { StrataBackend, productManifest } from './lifecycle.js';
import { provenanceTest, reproTest, runShape, productHash } from './proofs.js';
import { FileStore, type LedgerStore } from './store.js';
import { generateTouchReport } from './touch-report.js';
import type { AcceptanceSpec, EnvironmentId, LedgerEvent } from './types.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'strata-ledger-'));
const open = (env: EnvironmentId, dir = tmp()) => ActivityLedger.open(env, new FileStore(env, dir));
const backend = async (env: EnvironmentId, dir = tmp(), perms = ['backend']) => new StrataBackend(await open(env, dir), { runPermissions: perms });
const SPEC: AcceptanceSpec = {
  version: '1',
  functionalSpecs: ['records events'],
  nonfunctionalSpecs: ['append-only'],
  deliverable: 'demo product',
  testMethod: 'repro + provenance',
  expectedOutcomes: ['PASS'],
  approvalAuthority: 'ron',
};

function fixtureRoot(): string {
  const root = tmp();
  mkdirSync(join(root, 'product'));
  writeFileSync(join(root, 'product', 'a.txt'), 'alpha');
  writeFileSync(join(root, 'product', 'b.txt'), 'beta');
  return root;
}

/** One complete lifecycle in one environment, with simulated approval. */
async function fullRun(env: EnvironmentId, dir: string, root: string) {
  const b = await backend(env, dir);
  const q = await b.registerQuery('Build the thing', 'ron');
  const a = await b.createAcceptance(q, SPEC, 'backend');
  assert.equal(a.status, 'PENDING_APPROVAL');
  assert.ok(await b.approveAcceptance(a.acceptanceId, 'ron', 'ACCEPTANCE MADE', 'test:approval'));
  const auth = await b.authorizeExecution(a.acceptanceId, 'backend', '1');
  assert.ok(auth.authorized);
  const runId = auth.runId;
  await b.startRun(runId, 'backend');
  await b.toolCall(runId, 'backend', 'tests', 'success', { detail: { command: 'npm test' } });
  await b.completeRun(runId, 'backend');
  await b.recordProduct(runId, 'backend', { artifactId: 'demo', version: '1', location: 'product', manifest: productManifest(root, ['product/a.txt', 'product/b.txt']) });
  return { b, q, a, runId };
}

async function observe(b: StrataBackend, runId: string) {
  const events = await b.ledger.readAll();
  return { shape: runShape(events, runId), productHash: productHash(events, runId), testsPassed: 1, testsFailed: 0 };
}

test('backend sets Event ID, Environment ID and Timestamp; caller cannot', async () => {
  const l = await open('dev-test');
  const e = await l.append({ queryId: 'Q1', actorId: 'x', action: 'query.registered', resourceId: 'Q1', result: 'success' });
  assert.match(e.eventId, /^evt_/);
  assert.equal(e.environmentId, 'dev-test');
  assert.match(e.timestamp, /Z$|[+-]\d\d:\d\d$/);
  assert.equal(e.seq, 1);
  for (const field of ['eventId', 'environmentId', 'timestamp', 'integrityRef']) {
    await assert.rejects(l.append({ queryId: 'Q1', actorId: 'x', action: 'query.registered', resourceId: 'Q1', result: 'success', [field]: 'forged' } as never), /Backend-controlled/);
  }
});

test('every event carries all 13 Draft v0.1 fields', async () => {
  const l = await open('dev-test');
  const e = await l.append({ queryId: 'Q1', actorId: 'x', action: 'query.registered', resourceId: 'Q1', result: 'success' });
  for (const f of ['eventId', 'queryId', 'acceptanceId', 'runId', 'environmentId', 'timestamp', 'actorId', 'action', 'resourceId', 'beforeRef', 'afterRef', 'result', 'evidenceRef', 'integrityRef']) {
    assert.ok(f in e, `missing ${f}`);
  }
});

test('ledger has no update or delete path', () => {
  for (const name of Object.getOwnPropertyNames(ActivityLedger.prototype)) {
    assert.doesNotMatch(name, /update|delete|remove|edit|set|truncate|clear/i);
  }
});

test('tamper: an edited, removed or reordered line makes verify FAIL', async () => {
  for (const mutate of [
    (lines: string[]) => { lines[1] = lines[1].replace('"success"', '"failure"'); },
    (lines: string[]) => { lines.splice(1, 1); },
    (lines: string[]) => { [lines[0], lines[1]] = [lines[1], lines[0]]; },
  ]) {
    const dir = tmp();
    const store = new FileStore('dev-test', dir);
    const l = await ActivityLedger.open('dev-test', store);
    for (let i = 0; i < 3; i++) await l.append({ queryId: 'Q1', actorId: 'x', action: 'backend.op', resourceId: `r${i}`, result: 'success' });
    assert.equal((await l.verify()).status, 'PASS');
    const lines = readFileSync(store.file, 'utf8').trim().split('\n');
    mutate(lines);
    writeFileSync(store.file, lines.join('\n') + '\n');
    assert.equal(verifyLedgerFile(store.file, 'dev-test').status, 'FAIL');
    await assert.rejects(open('dev-test', dir), /broken chain/);
  }
});

test('environment separation: a store cannot be opened as the other environment', async () => {
  const dir = tmp();
  new FileStore('dev-test', dir);
  assert.throws(() => new FileStore('production-live', dir), /Environment separation/);
  await assert.rejects(ActivityLedger.open('production-live', new FileStore('dev-test', tmp())), /Environment separation/);
});

test('a store that rejects a write leaves the ledger head unchanged', async () => {
  const events: LedgerEvent[] = [];
  let fail = false;
  const store: LedgerStore = {
    environmentId: 'dev-test', label: 'memory',
    readAll: async () => [...events],
    insert: async (e) => { if (fail) throw new Error('database refused'); events.push(e); },
  };
  const l = await ActivityLedger.open('dev-test', store);
  await l.append({ queryId: 'Q1', actorId: 'x', action: 'backend.op', resourceId: 'r', result: 'success' });
  const head = l.headHash;
  fail = true;
  await assert.rejects(l.append({ queryId: 'Q1', actorId: 'x', action: 'backend.op', resourceId: 'r', result: 'success' }), /refused/);
  assert.equal(l.headHash, head);
});

test('missing acceptance specs = HOLD, and a HOLD cannot be run', async () => {
  const b = await backend('dev-test');
  const q = await b.registerQuery('Build it', 'ron');
  const a = await b.createAcceptance(q, { ...SPEC, testMethod: '', expectedOutcomes: [] }, 'backend');
  assert.equal(a.status, 'HOLD');
  assert.deepEqual(a.missing, ['testMethod', 'expectedOutcomes']);
  assert.equal((await b.authorizeExecution(a.acceptanceId, 'backend', '1')).authorized, false);
});

test('clarification or "yes" is not acceptance; only the authority with the phrase counts', async () => {
  const b = await backend('dev-test');
  const q = await b.registerQuery('Build it', 'ron');
  const a = await b.createAcceptance(q, SPEC, 'backend');
  assert.equal(await b.approveAcceptance(a.acceptanceId, 'ron', 'yes sounds good', 'e'), false);
  assert.equal(await b.approveAcceptance(a.acceptanceId, 'someone-else', 'ACCEPTANCE MADE', 'e'), false);
  assert.equal((await b.authorizeExecution(a.acceptanceId, 'backend', '1')).authorized, false);
  assert.equal(await b.approveAcceptance(a.acceptanceId, 'ron', 'Acceptance made', 'e'), true);
});

test('authorization denied for wrong version or actor without permission', async () => {
  const b = await backend('dev-test');
  const q = await b.registerQuery('Build it', 'ron');
  const a = await b.createAcceptance(q, SPEC, 'backend');
  await b.approveAcceptance(a.acceptanceId, 'ron', 'ACCEPTANCE MADE', 'e');
  assert.equal((await b.authorizeExecution(a.acceptanceId, 'backend', '2')).authorized, false);
  assert.equal((await b.authorizeExecution(a.acceptanceId, 'intruder', '1')).authorized, false);
  assert.equal((await b.ledger.readAll()).filter((e) => e.action === 'run.denied').length, 2);
});

test('decision: HOLD without tests, FAIL on failed test, PASS with all evidence', async () => {
  const root = fixtureRoot();
  const { b, q, a, runId } = await fullRun('dev-test', tmp(), root);
  const target = { queryId: q, acceptanceId: a.acceptanceId, runId };
  assert.equal((await b.decide(target, 'backend')).decision, 'HOLD');

  await b.recordTest(runId, 'backend', 'provenance', await provenanceTest(b.ledger, runId, root, 'test'));
  const obs = await observe(b, runId);
  await b.recordTest(runId, 'backend', 'repro', reproTest(obs, { ...obs, productHash: 'sha256:other' }, {}, 'test'));
  assert.equal((await b.decide(target, 'backend')).decision, 'FAIL');

  await b.recordTest(runId, 'backend', 'repro', reproTest(obs, obs, {}, 'test'));
  assert.equal((await b.decide(target, 'backend')).decision, 'PASS');
});

test('Dev/Test PASS is never inherited by Production/Live', async () => {
  const root = fixtureRoot();
  const { b: dev, q, a, runId } = await fullRun('dev-test', tmp(), root);
  await dev.recordTest(runId, 'backend', 'provenance', await provenanceTest(dev.ledger, runId, root, 't'));
  const obs = await observe(dev, runId);
  await dev.recordTest(runId, 'backend', 'repro', reproTest(obs, obs, {}, 't'));
  assert.equal((await dev.decide({ queryId: q, acceptanceId: a.acceptanceId, runId }, 'backend')).decision, 'PASS');
  const ticket = await dev.requestPromotion(runId, 'backend');

  const prod = await backend('production-live');
  assert.equal((await prod.authorizeExecution(a.acceptanceId, 'backend', '1')).authorized, false);
  const pq = await prod.receivePromotion(ticket, 'Build the thing', 'ron', 'backend');
  const pa = await prod.createAcceptance(pq, SPEC, 'backend');
  assert.equal((await prod.authorizeExecution(pa.acceptanceId, 'backend', '1')).authorized, false);
  assert.equal((await prod.decide({ queryId: pq, acceptanceId: pa.acceptanceId, runId: null }, 'backend')).decision, 'HOLD');
  await assert.rejects(prod.startRun(runId, 'backend'), /not authorized in production-live/);
});

test('repro across environments: same accepted query gives the same ledger shape and product', async () => {
  const root = fixtureRoot();
  const dev = await fullRun('dev-test', tmp(), root);
  const prod = await fullRun('production-live', tmp(), root);
  assert.deepEqual((await observe(dev.b, dev.runId)).shape, (await observe(prod.b, prod.runId)).shape);
  assert.equal((await observe(dev.b, dev.runId)).productHash, (await observe(prod.b, prod.runId)).productHash);
});

test('provenance FAILs when the product changes after it was recorded', async () => {
  const root = fixtureRoot();
  const { b, runId } = await fullRun('dev-test', tmp(), root);
  assert.equal((await provenanceTest(b.ledger, runId, root, 't')).passed, true);
  writeFileSync(join(root, 'product', 'a.txt'), 'changed');
  assert.equal((await provenanceTest(b.ledger, runId, root, 't')).passed, false);
});

test('a product manifest whose hash does not match its file list is refused', async () => {
  const root = fixtureRoot();
  const b = await backend('dev-test');
  const q = await b.registerQuery('Build it', 'ron');
  const a = await b.createAcceptance(q, SPEC, 'backend');
  await b.approveAcceptance(a.acceptanceId, 'ron', 'ACCEPTANCE MADE', 'e');
  const auth = await b.authorizeExecution(a.acceptanceId, 'backend', '1');
  assert.ok(auth.authorized);
  await b.startRun(auth.runId, 'backend');
  await b.completeRun(auth.runId, 'backend');
  const m = productManifest(root, ['product/a.txt']);
  await assert.rejects(b.recordProduct(auth.runId, 'backend', { artifactId: 'x', version: '1', location: 'p', manifest: { ...m, sha256: 'forged' } }), /does not match/);
});

test('a correction is a new event pointing to the old one', async () => {
  const b = await backend('dev-test', tmp(), []);
  const q = await b.registerQuery('Build it', 'ron');
  const first = (await b.ledger.readAll())[0];
  const c = await b.correct(first.eventId, 'ron', 'typo in requester note');
  assert.equal(c.beforeRef, `event:${first.eventId}`);
  assert.equal((await b.ledger.readAll()).length, 2);
  assert.equal(await b.queryText(q), 'Build it');
});

test('touch report is generated from the ledger and ends with integrity and decision', async () => {
  const root = fixtureRoot();
  const { b, q, a, runId } = await fullRun('dev-test', tmp(), root);
  await b.decide({ queryId: q, acceptanceId: a.acceptanceId, runId }, 'backend');
  const md = generateTouchReport('Report', [{ environmentId: 'dev-test', label: b.ledger.label, events: await b.ledger.readAll(), note: 'test' }]);
  assert.match(md, /### Integrity check[\s\S]*\*\*PASS\*\*/);
  assert.match(md, /### Decision\n\n\*\*HOLD\*\*/);
  assert.match(md, /tool.call `npm test`/);
});
